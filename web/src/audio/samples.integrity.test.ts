import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  SFX,
  LOOPS,
  sfxFiles,
  loopFile,
  pickTake,
  level,
} from "./samples.ts";

// ---------------------------------------------------------------------------
// SFX catalogue
// ---------------------------------------------------------------------------
describe("SFX catalogue", () => {
  const entries = Object.entries(SFX) as [string, number][];

  it("is non-empty", () => {
    assert.ok(entries.length > 0);
  });

  it("every key is a non-empty string", () => {
    for (const [k] of entries) {
      assert.equal(typeof k, "string");
      assert.ok(k.length > 0, `empty key found`);
    }
  });

  it("every value is a non-negative integer", () => {
    for (const [k, v] of entries) {
      assert.equal(typeof v, "number", `${k} value is not a number`);
      assert.ok(Number.isInteger(v), `${k} value ${v} is not an integer`);
      assert.ok(v >= 0, `${k} value ${v} is negative`);
    }
  });

  it("keys are unique (no duplicates in Object.keys)", () => {
    const keys = Object.keys(SFX);
    assert.equal(keys.length, new Set(keys).size);
  });

  it("contains the well-known cues referenced in the source comments", () => {
    const keys = Object.keys(SFX);
    for (const expected of [
      "swing_l", "swing_h", "hit_l", "hit_h", "hurt", "block", "parry",
      "crit", "dodge", "death", "pickup", "reward", "quest", "gate",
      "craft", "chop", "mine", "fibre", "ember", "growl", "thud", "ui",
      "deny", "step_grass", "step_dirt", "step_stone", "step_wood",
      "owl", "wolf", "crow", "thunder", "drip",
    ]) {
      assert.ok(keys.includes(expected), `missing SFX key "${expected}"`);
    }
  });

  it("pins the exact take counts for a few representative cues", () => {
    assert.equal(SFX.hit_l, 5);
    assert.equal(SFX.block, 3);
    assert.equal(SFX.ui, 3);
    assert.equal(SFX.owl, 0);
    assert.equal(SFX.thunder, 1);
    assert.equal(SFX.wolf, 2);
  });
});

// ---------------------------------------------------------------------------
// LOOPS catalogue
// ---------------------------------------------------------------------------
describe("LOOPS catalogue", () => {
  it("is a non-empty readonly array", () => {
    assert.ok(Array.isArray(LOOPS));
    assert.ok(LOOPS.length > 0);
  });

  it("contains only non-empty strings", () => {
    for (const id of LOOPS) {
      assert.equal(typeof id, "string");
      assert.ok(id.length > 0);
    }
  });

  it("has no duplicates", () => {
    assert.equal(LOOPS.length, new Set(LOOPS).size);
  });

  it("every entry uses its ambience catalogue namespace", () => {
    for (const id of LOOPS) {
      assert.match(id, /^(amb_|place_|terrain_|wx_|ix_portal_bed$)/);
    }
  });

  it("pins the exact set", () => {
    assert.deepEqual(
      [...LOOPS].sort(),
      [
        "amb_crypt", "amb_forest", "amb_night", "amb_rain", "amb_water", "amb_wind",
        "place_gate_wind", "place_hearth", "place_livestock", "place_village", "place_water",
        "terrain_deep", "terrain_drips", "wx_birds", "wx_gust", "wx_insects", "wx_leaves",
        "wx_rain", "wx_roof", "ix_portal_bed",
      ].sort(),
    );
  });
});

// ---------------------------------------------------------------------------
// sfxFiles
// ---------------------------------------------------------------------------
describe("sfxFiles", () => {
  it("returns an empty array when take count is 0", () => {
    assert.deepEqual(sfxFiles("owl"), []);
  });

  it("returns correct paths for a cue with 1 take", () => {
    assert.deepEqual(sfxFiles("thunder"), ["/audio/sfx/thunder_1"]);
  });

  it("returns correct paths for a cue with multiple takes", () => {
    const files = sfxFiles("hit_l");
    assert.equal(files.length, 5);
    for (let i = 0; i < 5; i++) {
      assert.equal(files[i], `/audio/sfx/hit_l_${i + 1}`);
    }
  });

  it("path count matches the SFX take count for every cue", () => {
    for (const [id, n] of Object.entries(SFX) as [keyof typeof SFX, number][]) {
      assert.equal(sfxFiles(id).length, n, `sfxFiles("${id}") length mismatch`);
    }
  });

  it("no path contains a file extension", () => {
    for (const id of Object.keys(SFX) as (keyof typeof SFX)[]) {
      for (const f of sfxFiles(id)) {
        assert.ok(!f.includes("."), `"${f}" contains a dot`);
      }
    }
  });
});

// ---------------------------------------------------------------------------
// loopFile
// ---------------------------------------------------------------------------
describe("loopFile", () => {
  it("returns the correct base path for every loop", () => {
    for (const id of LOOPS) {
      assert.equal(loopFile(id), `/audio/amb/${id}`);
    }
  });

  it("path contains no file extension", () => {
    for (const id of LOOPS) {
      assert.ok(!loopFile(id).includes("."), `"${loopFile(id)}" contains a dot`);
    }
  });
});

// ---------------------------------------------------------------------------
// pickTake
// ---------------------------------------------------------------------------
describe("pickTake", () => {
  // --- n <= 1 always returns 0 ---
  it("returns 0 when n is 0", () => {
    assert.equal(pickTake(0, undefined, 0.5), 0);
  });

  it("returns 0 when n is 1 regardless of r", () => {
    for (const r of [0, 0.25, 0.5, 0.75, 0.999]) {
      assert.equal(pickTake(1, undefined, r), 0);
      assert.equal(pickTake(1, 0, r), 0);
    }
  });

  // --- range invariant ---
  it("always returns a value in [0, n) for various n and r", () => {
    for (const n of [2, 3, 5, 10]) {
      for (let r = 0; r < 1; r += 0.05) {
        for (const last of [undefined, -1, 0, 1, n - 1, n]) {
          const v = pickTake(n, last, r);
          assert.ok(v >= 0, `pickTake(${n}, ${last}, ${r}) = ${v} < 0`);
          assert.ok(v < n, `pickTake(${n}, ${last}, ${r}) = ${v} >= ${n}`);
        }
      }
    }
  });

  // --- never repeats last ---
  it("never returns last when n >= 2 and last is in [0, n)", () => {
    for (const n of [2, 3, 5, 8]) {
      for (let last = 0; last < n; last++) {
        for (let r = 0; r < 1; r += 0.01) {
          const v = pickTake(n, last, r);
          assert.notEqual(v, last, `pickTake(${n}, ${last}, ${r}) repeated last`);
        }
      }
    }
  });

  // --- determinism ---
  it("is deterministic for the same inputs", () => {
    for (const n of [2, 5]) {
      for (const last of [undefined, 0, 1]) {
        for (const r of [0, 0.3, 0.99]) {
          assert.equal(pickTake(n, last, r), pickTake(n, last, r));
        }
      }
    }
  });

  // --- uniform coverage ---
  it("can reach every non-last index for n = 5", () => {
    const n = 5;
    for (let last = 0; last < n; last++) {
      const seen = new Set<number>();
      for (let r = 0; r < 1; r += 0.001) seen.add(pickTake(n, last, r));
      const expected = new Set(Array.from({ length: n }, (_, i) => i));
      expected.delete(last);
      assert.deepEqual(seen, expected, `last=${last}: did not cover all non-last indices`);
    }
  });

  // --- boundary r values ---
  it("r = 0 gives the lowest possible take", () => {
    // With last = undefined, r = 0 → floor(0 * n) = 0
    assert.equal(pickTake(5, undefined, 0), 0);
    // With last = 0, the mapping skips 0, so result should be 1
    assert.equal(pickTake(5, 0, 0), 1);
  });

  it("r just below 1 gives the highest possible take", () => {
    const r = 0.9999;
    assert.equal(pickTake(5, undefined, r), 4);
    // With last = 4, highest reachable is 3
    assert.equal(pickTake(5, 4, r), 3);
  });

  // --- last out of range behaves like undefined ---
  it("treats last < 0 as undefined (no exclusion)", () => {
    // When last is negative, the code falls through to the simple branch
    const r = 0.5;
    assert.equal(pickTake(4, -1, r), pickTake(4, undefined, r));
  });

  it("treats last >= n as undefined (no exclusion)", () => {
    const r = 0.5;
    assert.equal(pickTake(4, 4, r), pickTake(4, undefined, r));
    assert.equal(pickTake(4, 100, r), pickTake(4, undefined, r));
  });
});

// ---------------------------------------------------------------------------
// level
// ---------------------------------------------------------------------------
describe("level", () => {
  /** Helper: build a fake AudioBuffer-like object from mono samples. */
  function mono(samples: Float32Array, sampleRate = 44100) {
    return {
      numberOfChannels: 1,
      sampleRate,
      length: samples.length,
      getChannelData(_ch: number) { return samples; },
    };
  }

  function stereo(left: Float32Array, right: Float32Array, sampleRate = 44100) {
    const data = [left, right];
    return {
      numberOfChannels: 2,
      sampleRate,
      length: left.length,
      getChannelData(ch: number) { return data[ch]; },
    };
  }

  it("returns 0 for a silent buffer", () => {
    const buf = mono(new Float32Array(4410));
    assert.equal(level(buf), 0);
  });

  it("returns a positive value for a non-silent buffer", () => {
    const samples = new Float32Array(4410);
    samples.fill(0.5);
    assert.ok(level(mono(samples)) > 0);
  });

  it("returns 1.0 for a full-scale DC buffer (all 1.0)", () => {
    // RMS of a constant 1.0 signal is 1.0
    const samples = new Float32Array(4410);
    samples.fill(1.0);
    assert.ok(Math.abs(level(mono(samples)) - 1.0) < 1e-6);
  });

  it("louder buffer has a higher level", () => {
    const quiet = new Float32Array(4410);
    quiet.fill(0.1);
    const loud = new Float32Array(4410);
    loud.fill(0.9);
    assert.ok(level(mono(loud)) > level(mono(quiet)));
  });

  it("is non-negative for any input", () => {
    const samples = new Float32Array(100);
    for (let i = 0; i < samples.length; i++) samples[i] = (i % 2 === 0 ? 1 : -1) * 0.3;
    assert.ok(level(mono(samples)) >= 0);
  });

  it("handles a very short buffer (1 sample)", () => {
    const samples = new Float32Array([0.7]);
    const lv = level(mono(samples));
    assert.ok(lv >= 0);
    assert.ok(Math.abs(lv - 0.7) < 1e-6);
  });

  it("handles a buffer shorter than the 50ms window", () => {
    // 50ms at 44100 = 2205 samples; use 100 samples
    const samples = new Float32Array(100);
    samples.fill(0.5);
    const lv = level(mono(samples));
    assert.ok(Math.abs(lv - 0.5) < 1e-6);
  });

  it("finds the loudest 50ms window, not the whole-file average", () => {
    // 1 second of silence with a 50ms burst of 1.0 in the middle
    const sr = 44100;
    const samples = new Float32Array(sr);
    const burstStart = Math.floor(sr / 2);
    const burstLen = Math.floor(sr * 0.05);
    for (let i = burstStart; i < burstStart + burstLen; i++) samples[i] = 1.0;
    const lv = level(mono(samples, sr));
    // The loudest window should be ~1.0, not the whole-file average which is much lower
    assert.ok(lv > 0.9, `expected level near 1.0, got ${lv}`);
  });

  it("stereo: averages energy across channels", () => {
    const n = 4410;
    const left = new Float32Array(n);
    const right = new Float32Array(n);
    left.fill(1.0);
    right.fill(0.0);
    const lv = level(stereo(left, right));
    // RMS of [1,0] per-sample: sqrt((1+0)/(2)) = sqrt(0.5) ≈ 0.707
    assert.ok(Math.abs(lv - Math.SQRT1_2) < 1e-4, `expected ~0.707, got ${lv}`);
  });

  it("is deterministic", () => {
    const samples = new Float32Array(4410);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.sin(i * 0.1);
    const buf = mono(samples);
    assert.equal(level(buf), level(buf));
  });
});
