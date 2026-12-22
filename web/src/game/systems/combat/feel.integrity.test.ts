import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  FAMILY_HIT_STOP,
  CRIT_STOP,
  HEAVY_STOP_MUL,
  SHAKE_CAP,
  feelFor,
  type Feel,
} from "./feel.ts";
import { HIT_STOP_MAX } from "./impact.ts";

// ---------------------------------------------------------------------------
// Helpers – mirror the source's internal logic so tests derive values exactly
// ---------------------------------------------------------------------------
const DEFAULT_STOP = 0.055;

const ev = (family: string, slot: "light" | "heavy" = "light") =>
  ({ attack: `${family}.${slot}` }) as any;

const families = Object.keys(FAMILY_HIT_STOP);

// ---------------------------------------------------------------------------
// Exported constants
// ---------------------------------------------------------------------------
describe("FAMILY_HIT_STOP", () => {
  it("contains exactly the documented families", () => {
    const expected = new Set(["dagger", "sword", "spear", "axe", "mace", "greatsword", "fists", "pick"]);
    assert.deepStrictEqual(new Set(families), expected);
  });

  it("every value is a positive number", () => {
    for (const f of families) {
      assert.ok(FAMILY_HIT_STOP[f] > 0, `${f} should be positive`);
    }
  });

  it("every value is at most HIT_STOP_MAX", () => {
    for (const f of families) {
      assert.ok(FAMILY_HIT_STOP[f] <= HIT_STOP_MAX, `${f} exceeds HIT_STOP_MAX`);
    }
  });

  it("has the exact per-family values from §6.5", () => {
    assert.equal(FAMILY_HIT_STOP["dagger"], 0.04);
    assert.equal(FAMILY_HIT_STOP["sword"], 0.055);
    assert.equal(FAMILY_HIT_STOP["spear"], 0.055);
    assert.equal(FAMILY_HIT_STOP["axe"], 0.075);
    assert.equal(FAMILY_HIT_STOP["mace"], 0.075);
    assert.equal(FAMILY_HIT_STOP["greatsword"], 0.095);
    assert.equal(FAMILY_HIT_STOP["fists"], 0.04);
    assert.equal(FAMILY_HIT_STOP["pick"], 0.055);
  });
});

describe("CRIT_STOP", () => {
  it("equals 0.025", () => {
    assert.equal(CRIT_STOP, 0.025);
  });
});

describe("HEAVY_STOP_MUL", () => {
  it("equals 0.09 / 0.055", () => {
    assert.equal(HEAVY_STOP_MUL, 0.09 / 0.055);
  });
});

describe("SHAKE_CAP", () => {
  it("equals 0.3", () => {
    assert.equal(SHAKE_CAP, 0.3);
  });
});

// ---------------------------------------------------------------------------
// feelFor – light hits
// ---------------------------------------------------------------------------
describe("feelFor – light hits", () => {
  it("returns correct hitStop for every known family", () => {
    for (const f of families) {
      const r = feelFor(ev(f, "light"));
      assert.equal(r.hitStop, Math.min(HIT_STOP_MAX, FAMILY_HIT_STOP[f]));
    }
  });

  it("uses DEFAULT_STOP for an unknown family", () => {
    const r = feelFor(ev("unknown", "light"));
    assert.equal(r.hitStop, Math.min(HIT_STOP_MAX, DEFAULT_STOP));
  });

  it("shake uses base 0.1 for light hits", () => {
    const r = feelFor(ev("sword", "light"), { shakeScale: 1 });
    const expectedStop = FAMILY_HIT_STOP["sword"];
    const expectedShake = Math.min(SHAKE_CAP, 0.1 * (expectedStop / DEFAULT_STOP));
    assert.equal(r.shake, expectedShake);
  });
});

// ---------------------------------------------------------------------------
// feelFor – heavy hits
// ---------------------------------------------------------------------------
describe("feelFor – heavy hits", () => {
  it("multiplies hitStop by HEAVY_STOP_MUL", () => {
    for (const f of families) {
      const r = feelFor(ev(f, "heavy"));
      const raw = FAMILY_HIT_STOP[f] * HEAVY_STOP_MUL;
      assert.equal(r.hitStop, Math.min(HIT_STOP_MAX, Math.max(0, raw)));
    }
  });

  it("shake uses base 0.22 for heavy hits", () => {
    const r = feelFor(ev("sword", "heavy"), { shakeScale: 1 });
    const stop = Math.min(HIT_STOP_MAX, FAMILY_HIT_STOP["sword"] * HEAVY_STOP_MUL);
    const expectedShake = Math.min(SHAKE_CAP, 0.22 * (stop / (DEFAULT_STOP * HEAVY_STOP_MUL)));
    assert.equal(r.shake, expectedShake);
  });
});

// ---------------------------------------------------------------------------
// feelFor – crit modifier
// ---------------------------------------------------------------------------
describe("feelFor – crit", () => {
  it("adds CRIT_STOP to hitStop for a light hit", () => {
    const r = feelFor(ev("sword", "light"), { crit: true });
    const expected = Math.min(HIT_STOP_MAX, FAMILY_HIT_STOP["sword"] + CRIT_STOP);
    assert.equal(r.hitStop, expected);
  });

  it("adds CRIT_STOP to hitStop for a heavy hit", () => {
    const r = feelFor(ev("dagger", "heavy"), { crit: true });
    const raw = FAMILY_HIT_STOP["dagger"] * HEAVY_STOP_MUL + CRIT_STOP;
    assert.equal(r.hitStop, Math.min(HIT_STOP_MAX, Math.max(0, raw)));
  });

  it("crit false behaves like no crit option", () => {
    const a = feelFor(ev("axe", "light"), { crit: false });
    const b = feelFor(ev("axe", "light"));
    assert.deepStrictEqual(a, b);
  });
});

// ---------------------------------------------------------------------------
// feelFor – hitStop clamping
// ---------------------------------------------------------------------------
describe("feelFor – hitStop clamping", () => {
  it("hitStop never exceeds HIT_STOP_MAX", () => {
    // greatsword heavy crit is the largest possible
    const r = feelFor(ev("greatsword", "heavy"), { crit: true });
    assert.ok(r.hitStop <= HIT_STOP_MAX);
  });

  it("hitStop is never negative (unknown family, no crit)", () => {
    const r = feelFor(ev("unknown", "light"));
    assert.ok(r.hitStop >= 0);
  });
});

// ---------------------------------------------------------------------------
// feelFor – shake
// ---------------------------------------------------------------------------
describe("feelFor – shake", () => {
  it("shake never exceeds SHAKE_CAP", () => {
    for (const f of families) {
      for (const slot of ["light", "heavy"] as const) {
        const r = feelFor(ev(f, slot), { crit: true, shakeScale: 1 });
        assert.ok(r.shake <= SHAKE_CAP, `${f}.${slot} crit shake exceeds cap`);
      }
    }
  });

  it("shake is 0 when shakeScale is 0", () => {
    const r = feelFor(ev("mace", "heavy"), { shakeScale: 0 });
    assert.equal(r.shake, 0);
  });

  it("shake scales linearly with shakeScale", () => {
    const full = feelFor(ev("axe", "light"), { shakeScale: 1 });
    const half = feelFor(ev("axe", "light"), { shakeScale: 0.5 });
    assert.ok(Math.abs(half.shake - full.shake * 0.5) < 1e-12);
  });

  it("shakeScale is clamped to [0,1] – negative treated as 0", () => {
    const r = feelFor(ev("sword", "light"), { shakeScale: -5 });
    assert.equal(r.shake, 0);
  });

  it("shakeScale is clamped to [0,1] – above 1 treated as 1", () => {
    const a = feelFor(ev("sword", "light"), { shakeScale: 10 });
    const b = feelFor(ev("sword", "light"), { shakeScale: 1 });
    assert.equal(a.shake, b.shake);
  });

  it("respects custom baseShake", () => {
    const base = 0.05;
    const r = feelFor(ev("sword", "light"), { baseShake: base, shakeScale: 1 });
    const stop = FAMILY_HIT_STOP["sword"];
    const expected = Math.min(SHAKE_CAP, base * (stop / DEFAULT_STOP));
    assert.equal(r.shake, expected);
  });
});

// ---------------------------------------------------------------------------
// feelFor – haptic
// ---------------------------------------------------------------------------
describe("feelFor – haptic", () => {
  it("haptic is 0 when haptics option is false", () => {
    const r = feelFor(ev("sword", "light"), { haptics: false });
    assert.equal(r.haptic, 0);
  });

  it("haptic is positive when haptics is true", () => {
    const r = feelFor(ev("sword", "light"), { haptics: true });
    assert.ok(r.haptic > 0);
  });

  it("haptic defaults to enabled (no option)", () => {
    const r = feelFor(ev("sword", "light"));
    assert.ok(r.haptic > 0);
  });

  it("haptic equals Math.round(12 + stop * 400)", () => {
    for (const f of families) {
      const r = feelFor(ev(f, "light"));
      const stop = Math.min(HIT_STOP_MAX, FAMILY_HIT_STOP[f]);
      assert.equal(r.haptic, Math.round(12 + stop * 400));
    }
  });

  it("haptic increases with hitStop (monotonicity)", () => {
    const dagger = feelFor(ev("dagger", "light"));
    const greatsword = feelFor(ev("greatsword", "light"));
    assert.ok(greatsword.haptic > dagger.haptic);
  });
});

// ---------------------------------------------------------------------------
// feelFor – monotonicity / ordering of hitStop across families
// ---------------------------------------------------------------------------
describe("feelFor – hitStop ordering", () => {
  it("dagger < sword < axe < greatsword for light hits", () => {
    const d = feelFor(ev("dagger", "light")).hitStop;
    const s = feelFor(ev("sword", "light")).hitStop;
    const a = feelFor(ev("axe", "light")).hitStop;
    const g = feelFor(ev("greatsword", "light")).hitStop;
    assert.ok(d < s);
    assert.ok(s < a);
    assert.ok(a < g);
  });

  it("heavy hitStop > light hitStop for every family", () => {
    for (const f of families) {
      const light = feelFor(ev(f, "light")).hitStop;
      const heavy = feelFor(ev(f, "heavy")).hitStop;
      assert.ok(heavy > light, `${f} heavy should exceed light`);
    }
  });

  it("crit hitStop > non-crit hitStop for every family/slot", () => {
    for (const f of families) {
      for (const slot of ["light", "heavy"] as const) {
        const base = feelFor(ev(f, slot)).hitStop;
        const crit = feelFor(ev(f, slot), { crit: true }).hitStop;
        assert.ok(crit >= base, `${f}.${slot} crit should be >= base`);
      }
    }
  });
});

// ---------------------------------------------------------------------------
// feelFor – determinism
// ---------------------------------------------------------------------------
describe("feelFor – determinism", () => {
  it("returns identical results on repeated calls", () => {
    const a = feelFor(ev("mace", "heavy"), { crit: true, shakeScale: 0.7, haptics: true });
    const b = feelFor(ev("mace", "heavy"), { crit: true, shakeScale: 0.7, haptics: true });
    assert.deepStrictEqual(a, b);
  });
});

// ---------------------------------------------------------------------------
// feelFor – return shape
// ---------------------------------------------------------------------------
describe("feelFor – return shape", () => {
  it("returns an object with exactly hitStop, shake, haptic", () => {
    const r = feelFor(ev("sword", "light"));
    assert.deepStrictEqual(Object.keys(r).sort(), ["haptic", "hitStop", "shake"]);
  });

  it("all values are finite numbers", () => {
    const r = feelFor(ev("pick", "heavy"), { crit: true, shakeScale: 0.5, haptics: true });
    for (const k of ["hitStop", "shake", "haptic"] as const) {
      assert.equal(typeof r[k], "number");
      assert.ok(Number.isFinite(r[k]), `${k} should be finite`);
    }
  });
});

// ---------------------------------------------------------------------------
// feelFor – default options
// ---------------------------------------------------------------------------
describe("feelFor – default options", () => {
  it("works with no options object at all", () => {
    const r = feelFor(ev("sword", "light"));
    assert.equal(typeof r.hitStop, "number");
    assert.equal(typeof r.shake, "number");
    assert.equal(typeof r.haptic, "number");
  });

  it("empty options object matches defaults", () => {
    const a = feelFor(ev("sword", "light"));
    const b = feelFor(ev("sword", "light"), {});
    assert.deepStrictEqual(a, b);
  });
});
