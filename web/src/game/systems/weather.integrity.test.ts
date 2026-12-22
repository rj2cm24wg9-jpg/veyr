import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  type Weather,
  type Climate,
  type WeatherLabel,
  CLEAR,
  CLIMATE,
  weatherSeed,
  weatherAt,
  weatherLabel,
  stepToward,
  fixedWeather,
  weatherLine,
  lightningGap,
} from "./weather.ts";

// ---------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------

const WEATHER_KEYS: (keyof Weather)[] = ["cloud", "precip", "storm", "fog", "wind"];

function assertInRange(v: number, lo: number, hi: number, msg?: string) {
  assert.ok(v >= lo && v <= hi, `${msg ?? "value"}: ${v} not in [${lo}, ${hi}]`);
}

function assertWeatherClamped(w: Weather, msg?: string) {
  for (const k of WEATHER_KEYS) {
    assertInRange(w[k], 0, 1, `${msg ?? "weather"}.${k}`);
  }
}

// ---------------------------------------------------------------------------
// CLEAR constant
// ---------------------------------------------------------------------------

describe("CLEAR constant", () => {
  it("has all fields in 0..1", () => {
    assertWeatherClamped(CLEAR, "CLEAR");
  });

  it("has zero precipitation, storm, and fog", () => {
    assert.equal(CLEAR.precip, 0);
    assert.equal(CLEAR.storm, 0);
    assert.equal(CLEAR.fog, 0);
  });

  it("has positive wind", () => {
    assert.ok(CLEAR.wind > 0, "CLEAR.wind should be > 0");
  });
});

// ---------------------------------------------------------------------------
// CLIMATE registry
// ---------------------------------------------------------------------------

describe("CLIMATE registry", () => {
  it("has at least one entry", () => {
    assert.ok(Object.keys(CLIMATE).length > 0);
  });

  it("every climate has wet, storm, fog, wind in 0..1", () => {
    for (const [name, c] of Object.entries(CLIMATE)) {
      assertInRange(c.wet, 0, 1, `${name}.wet`);
      assertInRange(c.storm, 0, 1, `${name}.storm`);
      assertInRange(c.fog, 0, 1, `${name}.fog`);
      assertInRange(c.wind, 0, 1, `${name}.wind`);
    }
  });

  it("floor, when present, is in 0..1", () => {
    for (const [name, c] of Object.entries(CLIMATE)) {
      if (c.floor !== undefined) {
        assertInRange(c.floor, 0, 1, `${name}.floor`);
      }
    }
  });

  it("keep has a floor and wet === 1 (perpetual storm)", () => {
    const keep = CLIMATE["keep"];
    assert.ok(keep, "keep climate must exist");
    assert.equal(keep.wet, 1);
    assert.ok(keep.floor !== undefined && keep.floor > 0);
  });

  it("waste has wet === 0 (no rain)", () => {
    const waste = CLIMATE["waste"];
    assert.ok(waste, "waste climate must exist");
    assert.equal(waste.wet, 0);
  });
});

// ---------------------------------------------------------------------------
// weatherSeed
// ---------------------------------------------------------------------------

describe("weatherSeed", () => {
  it("returns a non-negative integer", () => {
    const s = weatherSeed("hello");
    assert.ok(Number.isInteger(s) && s >= 0);
  });

  it("is deterministic", () => {
    assert.equal(weatherSeed("realm-42"), weatherSeed("realm-42"));
  });

  it("differs for different inputs", () => {
    assert.notEqual(weatherSeed("a"), weatherSeed("b"));
  });

  it("handles empty string without throwing", () => {
    const s = weatherSeed("");
    assert.ok(Number.isInteger(s) && s >= 0);
  });
});

// ---------------------------------------------------------------------------
// weatherAt – output clamping & invariants
// ---------------------------------------------------------------------------

describe("weatherAt", () => {
  const seed = weatherSeed("test-world");
  const mild: Climate = { wet: 0.5, storm: 0.5, fog: 0.5, wind: 0.3 };

  it("all fields are clamped 0..1 across many hours", () => {
    for (let h = 0; h < 240; h += 7) {
      assertWeatherClamped(weatherAt(seed, h, mild), `hour ${h}`);
    }
  });

  it("cloud >= precip and cloud >= storm (cloud covers rain/storm)", () => {
    for (let h = 0; h < 240; h += 3) {
      const w = weatherAt(seed, h, mild);
      assert.ok(w.cloud >= w.precip - 1e-9, `hour ${h}: cloud < precip`);
      assert.ok(w.cloud >= w.storm - 1e-9, `hour ${h}: cloud < storm`);
    }
  });

  it("waste climate never produces rain or storm", () => {
    const waste = CLIMATE["waste"];
    for (let h = 0; h < 300; h += 5) {
      const w = weatherAt(seed, h, waste);
      assert.equal(w.precip, 0, `waste precip at hour ${h}`);
      assert.equal(w.storm, 0, `waste storm at hour ${h}`);
    }
  });

  it("keep climate respects its floor for precip", () => {
    const keep = CLIMATE["keep"];
    for (let h = 0; h < 300; h += 5) {
      const w = weatherAt(seed, h, keep);
      assert.ok(w.precip >= keep.floor! - 1e-9, `keep precip ${w.precip} < floor ${keep.floor}`);
    }
  });

  it("negative hours do not throw or produce NaN", () => {
    const w = weatherAt(seed, -50, mild);
    assertWeatherClamped(w, "negative hours");
    for (const k of WEATHER_KEYS) assert.ok(!Number.isNaN(w[k]));
  });

  it("is deterministic: same inputs give same outputs", () => {
    const a = weatherAt(seed, 100, mild);
    const b = weatherAt(seed, 100, mild);
    for (const k of WEATHER_KEYS) assert.equal(a[k], b[k]);
  });
});

// ---------------------------------------------------------------------------
// weatherLabel
// ---------------------------------------------------------------------------

describe("weatherLabel", () => {
  it("CLEAR constant labels as 'clear'", () => {
    assert.equal(weatherLabel(CLEAR), "clear");
  });

  it("storm label when storm > 0.45", () => {
    assert.equal(weatherLabel({ cloud: 1, precip: 1, storm: 0.5, fog: 0, wind: 1 }), "storm");
  });

  it("rain label when precip > 0.12 and storm <= 0.45", () => {
    assert.equal(weatherLabel({ cloud: 0.9, precip: 0.5, storm: 0, fog: 0, wind: 0.3 }), "rain");
  });

  it("snow label when precip > 0.12 and cold flag set", () => {
    assert.equal(weatherLabel({ cloud: 0.9, precip: 0.5, storm: 0, fog: 0, wind: 0.3 }, true), "snow");
  });

  it("fog label when fog > 0.45 and no rain/storm", () => {
    assert.equal(weatherLabel({ cloud: 0.3, precip: 0, storm: 0, fog: 0.6, wind: 0.1 }), "fog");
  });

  it("overcast label when cloud > 0.55 and nothing else dominant", () => {
    assert.equal(weatherLabel({ cloud: 0.7, precip: 0, storm: 0, fog: 0, wind: 0.3 }), "overcast");
  });

  it("storm takes priority over rain", () => {
    assert.equal(weatherLabel({ cloud: 1, precip: 0.8, storm: 0.9, fog: 0.8, wind: 1 }), "storm");
  });
});

// ---------------------------------------------------------------------------
// fixedWeather round-trip through weatherLabel
// ---------------------------------------------------------------------------

describe("fixedWeather", () => {
  const labels: WeatherLabel[] = ["clear", "overcast", "rain", "snow", "storm", "fog"];

  it("every label round-trips through weatherLabel", () => {
    for (const l of labels) {
      const w = fixedWeather(l);
      const cold = l === "snow";
      assert.equal(weatherLabel(w, cold), l, `fixedWeather('${l}') did not round-trip`);
    }
  });

  it("all fields clamped 0..1", () => {
    for (const l of labels) {
      assertWeatherClamped(fixedWeather(l), l);
    }
  });
});

// ---------------------------------------------------------------------------
// stepToward – easing behaviour
// ---------------------------------------------------------------------------

describe("stepToward", () => {
  it("with dt=0 the weather does not change", () => {
    const cur: Weather = { ...CLEAR };
    const to = fixedWeather("storm");
    stepToward(cur, to, 0);
    for (const k of WEATHER_KEYS) assert.equal(cur[k], CLEAR[k]);
  });

  it("with very large dt the weather reaches the target", () => {
    const cur: Weather = { ...CLEAR };
    const to = fixedWeather("storm");
    stepToward(cur, to, 1e6);
    for (const k of WEATHER_KEYS) {
      assert.ok(Math.abs(cur[k] - to[k]) < 1e-6, `${k} did not converge`);
    }
  });

  it("moves monotonically toward the target over successive steps", () => {
    const cur: Weather = { ...CLEAR };
    const to = fixedWeather("rain");
    let prevDist = Infinity;
    for (let i = 0; i < 20; i++) {
      stepToward(cur, to, 1);
      const dist = WEATHER_KEYS.reduce((s, k) => s + (cur[k] - to[k]) ** 2, 0);
      assert.ok(dist <= prevDist + 1e-12, `distance increased at step ${i}`);
      prevDist = dist;
    }
  });

  it("negative dt is treated like dt=0 (no explosion)", () => {
    const cur: Weather = { cloud: 0.5, precip: 0.5, storm: 0.5, fog: 0.5, wind: 0.5 };
    const snapshot = { ...cur };
    stepToward(cur, fixedWeather("storm"), -10);
    for (const k of WEATHER_KEYS) assert.equal(cur[k], snapshot[k]);
  });
});

// ---------------------------------------------------------------------------
// weatherLine
// ---------------------------------------------------------------------------

describe("weatherLine", () => {
  it("returns null when from === to", () => {
    const labels: WeatherLabel[] = ["clear", "overcast", "rain", "snow", "storm", "fog"];
    for (const l of labels) assert.equal(weatherLine(l, l), null);
  });

  it("returns a non-empty string for meaningful transitions", () => {
    const transitions: [WeatherLabel, WeatherLabel][] = [
      ["clear", "storm"],
      ["clear", "rain"],
      ["clear", "snow"],
      ["clear", "fog"],
      ["rain", "clear"],
      ["storm", "rain"],
      ["fog", "clear"],
    ];
    for (const [a, b] of transitions) {
      const line = weatherLine(a, b);
      assert.ok(typeof line === "string" && line.length > 0, `${a}->${b} should produce a line`);
    }
  });
});

// ---------------------------------------------------------------------------
// lightningGap
// ---------------------------------------------------------------------------

describe("lightningGap", () => {
  it("returns a positive number for any valid storm and r", () => {
    for (const s of [0, 0.25, 0.5, 0.75, 1]) {
      for (const r of [0, 0.5, 1]) {
        const g = lightningGap(s, r);
        assert.ok(g > 0, `gap(${s}, ${r}) = ${g}`);
      }
    }
  });

  it("gap decreases as storm intensity increases (r fixed)", () => {
    const r = 0.5;
    let prev = Infinity;
    for (const s of [0, 0.2, 0.4, 0.6, 0.8, 1]) {
      const g = lightningGap(s, r);
      assert.ok(g <= prev + 1e-9, `gap should decrease with storm: ${g} > ${prev}`);
      prev = g;
    }
  });

  it("gap increases as r increases (storm fixed)", () => {
    const s = 0.7;
    let prev = -Infinity;
    for (const r of [0, 0.25, 0.5, 0.75, 1]) {
      const g = lightningGap(s, r);
      assert.ok(g >= prev - 1e-9, `gap should increase with r: ${g} < ${prev}`);
      prev = g;
    }
  });

  it("clamps storm outside 0..1 without producing NaN or negative", () => {
    assert.ok(lightningGap(-1, 0.5) > 0);
    assert.ok(lightningGap(2, 0.5) > 0);
    assert.ok(!Number.isNaN(lightningGap(-1, 0.5)));
    assert.ok(!Number.isNaN(lightningGap(2, 0.5)));
  });
});
