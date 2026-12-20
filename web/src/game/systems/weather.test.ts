import { test } from "node:test";
import assert from "node:assert/strict";
import { CLIMATE, fixedWeather, lightningGap, nextSeason, seasonAt, seasonBlend, stepToward, weatherAt, weatherLabel, weatherLine, weatherSeed, type Weather } from "./weather.ts";

const HOURS = 24 * 400;
const STEP = 0.05;

test("seasons follow the saved day, change at midnight, then repeat", () => {
  for (const [day, season] of [[1, "spring"], [4, "summer"], [7, "autumn"], [10, "winter"], [13, "spring"]] as const) {
    assert.equal(seasonAt(day * 24), season);
    assert.equal(seasonAt(day * 24 + 23.99), season);
    if (day > 1) {
      const justBefore = day * 24 - 0.001;
      assert.equal(nextSeason(seasonAt(justBefore)), season);
      assert.ok(seasonBlend(justBefore) > 0.999);
      assert.equal(seasonBlend(day * 24), 0);
    }
  }
});

test("a restored winter clock deterministically turns the same wet front into snow without thunder", () => {
  const seed = weatherSeed("winter-realm");
  // This seed has no thunderstorm in the first winter; its third winter includes one at 879.75.
  const hour = Array.from({ length: 72 * 4 }, (_, i) => 816 + i / 4)
    .find((h) => weatherLabel(weatherAt(seed, h, CLIMATE.over)) === "storm");
  assert.notEqual(hour, undefined);
  const time = hour!;
  const rain = weatherAt(seed, time, CLIMATE.over);
  const snow = weatherAt(seed, time, CLIMATE.over, seasonAt(time) === "winter");
  const saved = JSON.parse(JSON.stringify({ world: "winter-realm", day: Math.floor(time / 24), hour: time % 24 }));
  const reloaded = saved.day * 24 + saved.hour;
  assert.deepEqual(weatherAt(weatherSeed(saved.world), reloaded, CLIMATE.over, seasonAt(reloaded) === "winter"), snow);
  assert.equal(snow.precip, rain.precip);
  assert.equal(snow.storm, 0);
  assert.equal(weatherLabel(snow, true), "snow");
  assert.equal(weatherLine("snow", "clear"), "The snow stops falling.");
});

function share(zone: string, seed: number, pick: (w: Weather) => boolean): number {
  let n = 0, hit = 0;
  for (let h = 0; h < HOURS; h += STEP) {
    n++;
    if (pick(weatherAt(seed, h, CLIMATE[zone]))) hit++;
  }
  return hit / n;
}

test("the same world at the same hour has the same sky on every client", () => {
  const seed = weatherSeed("world-7f3a");
  for (const h of [0, 3.25, 17.9, 240.5, 9999.01]) {
    assert.deepEqual(weatherAt(seed, h, CLIMATE.over), weatherAt(seed, h, CLIMATE.over));
  }
  assert.notEqual(weatherSeed("world-7f3a"), weatherSeed("world-7f3b"));
});

test("every part of the weather stays within 0..1", () => {
  for (const zone of Object.keys(CLIMATE)) {
    for (let h = 0; h < 24 * 60; h += 0.37) {
      const w = weatherAt(12345, h, CLIMATE[zone]);
      for (const [k, v] of Object.entries(w)) assert.ok(v >= 0 && v <= 1 && Number.isFinite(v), `${zone} ${k}=${v} at ${h}`);
    }
  }
});

test("weather moves smoothly: no part jumps between two moments a few seconds apart", () => {
  // 0.02 h is 1.8 s of play
  for (const zone of ["over", "mire", "keep"]) {
    let prev = weatherAt(99, 0, CLIMATE[zone]);
    for (let h = 0.02; h < 24 * 30; h += 0.02) {
      const w = weatherAt(99, h, CLIMATE[zone]);
      for (const k of ["cloud", "precip", "storm", "fog", "wind"] as const) {
        assert.ok(Math.abs(w[k] - prev[k]) < 0.1, `${zone} ${k} jumped ${prev[k]} -> ${w[k]} at ${h}`);
      }
      prev = w;
    }
  }
});

test("Hearthfen is mostly fair, with real rain and the odd storm", () => {
  for (const seed of [1, 77, weatherSeed("solo"), 0xdeadbeef]) {
    const rain = share("over", seed, (w) => w.precip > 0.12);
    const storm = share("over", seed, (w) => w.storm > 0.45);
    const fair = share("over", seed, (w) => w.cloud < 0.3);
    assert.ok(rain > 0.08 && rain < 0.4, `seed ${seed}: rain ${rain}`);
    assert.ok(storm > 0.003 && storm < 0.15, `seed ${seed}: storm ${storm}`);
    assert.ok(fair > 0.3, `seed ${seed}: fair ${fair}`);
  }
});

test("lands differ: the Mire is wetter than the Kingsroad, the Keep never dries, the Wasteland never rains", () => {
  const seed = 4242;
  const wet = (z: string) => share(z, seed, (w) => w.precip > 0.12);
  assert.ok(wet("mire") > wet("kingdom") + 0.05);
  assert.equal(wet("keep"), 1);
  assert.equal(wet("waste"), 0);
  assert.ok(share("mire", seed, (w) => w.fog > 0.45) > share("kingdom", seed, (w) => w.fog > 0.45));
});

test("a spell of rain lasts minutes of play, not seconds", () => {
  let spells = 0, wetHours = 0, was = false;
  for (let h = 0; h < HOURS; h += STEP) {
    const on = weatherAt(31337, h, CLIMATE.over).precip > 0.12;
    if (on) wetHours += STEP;
    if (on && !was) spells++;
    was = on;
  }
  const meanMinutes = (wetHours / spells) * 1.5; // an hour of the world is 90 s
  assert.ok(meanMinutes > 2 && meanMinutes < 20, `mean spell ${meanMinutes} min`);
});

test("thunder only comes with heavy rain; mist only without rain, around dawn", () => {
  for (let h = 0; h < 24 * 200; h += 0.11) {
    const w = weatherAt(5, h, CLIMATE.mire);
    if (w.storm > 0.05) assert.ok(w.precip > 0.6, `storm ${w.storm} in precip ${w.precip}`);
    const hod = h % 24;
    if (w.fog > 0.45) assert.ok(hod > 2.5 && hod < 10 && w.precip < 0.6, `fog ${w.fog} at ${hod} precip ${w.precip}`);
  }
});

test("labels and lines", () => {
  assert.equal(weatherLabel(fixedWeather("storm")), "storm");
  assert.equal(weatherLabel(fixedWeather("rain")), "rain");
  assert.equal(weatherLabel(fixedWeather("rain"), true), "snow");
  assert.equal(weatherLabel(fixedWeather("fog")), "fog");
  assert.equal(weatherLabel(fixedWeather("overcast")), "overcast");
  assert.equal(weatherLabel(fixedWeather("clear")), "clear");
  assert.equal(weatherLine("clear", "clear"), null);
  assert.equal(weatherLine("clear", "overcast"), null);
  assert.match(weatherLine("overcast", "rain") ?? "", /Rain/);
  assert.match(weatherLine("rain", "storm") ?? "", /storm/);
  assert.match(weatherLine("storm", "clear") ?? "", /eases/);
});

test("drawn weather eases toward the truth and never overshoots", () => {
  const cur = fixedWeather("clear");
  const to = fixedWeather("storm");
  let last = cur.precip;
  for (let i = 0; i < 600; i++) {
    stepToward(cur, to, 1 / 30);
    assert.ok(cur.precip >= last && cur.precip <= 1);
    last = cur.precip;
  }
  assert.ok(cur.precip > 0.85, `after 20 s precip is ${cur.precip}`);
  const frozen = { ...cur };
  stepToward(cur, to, 0);
  assert.deepEqual(cur, frozen);
});

test("lightning comes faster as the storm grows", () => {
  assert.ok(lightningGap(1, 0) >= 6 && lightningGap(1, 1) <= 16);
  assert.ok(lightningGap(0.5, 0.5) > lightningGap(1, 0.5));
});
