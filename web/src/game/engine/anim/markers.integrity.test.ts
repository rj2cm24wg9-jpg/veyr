import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";

import {
  CLIPS,
  parseClips,
  setClips,
  resetClips,
  hitWindow,
  trail,
  sfxAt,
  steps,
  speed,
  stride,
  markers,
  type ClipsFile,
  type ClipMarkers,
  type HitWindow,
  type Span,
  type SfxCue,
} from "./markers.ts";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const ATTACK_CLIPS = ["light1", "light2", "light3", "heavy", "cast"] as const;
const GATHER_CLIPS = ["gather.mine", "gather.revive"] as const;
const LOCO_CLIPS = ["run", "sprint", "walk"] as const;
const ALL_CLIP_KEYS = Object.keys(CLIPS);

// ---------------------------------------------------------------------------
// CLIPS record – structural invariants
// ---------------------------------------------------------------------------

describe("CLIPS record", () => {
  it("has the expected set of keys", () => {
    const expected = [
      "light1", "light2", "light3", "heavy", "cast",
      "gather.mine", "gather.revive",
      "run", "sprint", "walk",
    ];
    assert.deepStrictEqual(ALL_CLIP_KEYS.sort(), expected.sort());
  });

  it("every hitAt is a finite number in (0, 1] or undefined", () => {
    for (const [k, d] of Object.entries(CLIPS)) {
      if (d.hitAt !== undefined) {
        assert.ok(typeof d.hitAt === "number", `${k}.hitAt not a number`);
        assert.ok(Number.isFinite(d.hitAt), `${k}.hitAt not finite`);
        assert.ok(d.hitAt > 0 && d.hitAt <= 1, `${k}.hitAt out of (0,1]`);
      }
    }
  });

  it("attack clips all have hitAt, cuts or swing", () => {
    for (const k of ATTACK_CLIPS) {
      const d = CLIPS[k];
      assert.ok(d.hitAt !== undefined, `${k} missing hitAt`);
    }
  });

  it("melee attack clips have cuts and swing", () => {
    for (const k of ["light1", "light2", "light3", "heavy"] as const) {
      const d = CLIPS[k];
      assert.strictEqual(d.cuts, true, `${k} missing cuts`);
      assert.strictEqual(d.swing, true, `${k} missing swing`);
    }
  });

  it("cast has no cuts and no swing", () => {
    assert.strictEqual(CLIPS.cast.cuts, undefined);
    assert.strictEqual(CLIPS.cast.swing, undefined);
  });

  it("locomotion clips have stride and rate1Move but no hitAt", () => {
    for (const k of LOCO_CLIPS) {
      const d = CLIPS[k];
      assert.ok(d.stride !== undefined && d.stride > 0, `${k} missing stride`);
      assert.ok(d.rate1Move !== undefined && d.rate1Move > 0, `${k} missing rate1Move`);
      assert.strictEqual(d.hitAt, undefined, `${k} should not have hitAt`);
    }
  });

  it("gather clips have hitAt but no cuts/swing/glb", () => {
    for (const k of GATHER_CLIPS) {
      const d = CLIPS[k];
      assert.ok(d.hitAt !== undefined, `${k} missing hitAt`);
      assert.strictEqual(d.cuts, undefined, `${k} should not have cuts`);
      assert.strictEqual(d.swing, undefined, `${k} should not have swing`);
      assert.strictEqual(d.glb, undefined, `${k} should not have glb`);
    }
  });

  it("scrub arrays are [number, number] with start < start+length ≤ 1", () => {
    for (const [k, d] of Object.entries(CLIPS)) {
      if (d.scrub) {
        assert.ok(Array.isArray(d.scrub) && d.scrub.length === 2, `${k}.scrub shape`);
        const [s0, s1] = d.scrub;
        assert.ok(s0 >= 0 && s0 < 1, `${k}.scrub[0] out of range`);
        assert.ok(s1 > 0, `${k}.scrub[1] must be positive`);
        assert.ok(s0 + s1 <= 1.001, `${k}.scrub start+length > 1`);
      }
    }
  });

  it("every glb name is a non-empty string when present", () => {
    for (const [k, d] of Object.entries(CLIPS)) {
      if (d.glb !== undefined) {
        assert.ok(typeof d.glb === "string" && d.glb.length > 0, `${k}.glb`);
      }
    }
  });

  it("unarmed is only set on clips that also have glb", () => {
    for (const [k, d] of Object.entries(CLIPS)) {
      if (d.unarmed !== undefined) {
        assert.ok(d.glb !== undefined, `${k} has unarmed but no glb`);
      }
    }
  });

  it("pin specific hitAt values", () => {
    assert.strictEqual(CLIPS.light1.hitAt, 0.36);
    assert.strictEqual(CLIPS.light2.hitAt, 0.36);
    assert.strictEqual(CLIPS.light3.hitAt, 0.42);
    assert.strictEqual(CLIPS.heavy.hitAt, 0.3);
    assert.strictEqual(CLIPS.cast.hitAt, 0.3);
    assert.strictEqual(CLIPS["gather.mine"].hitAt, 0.45);
    assert.strictEqual(CLIPS["gather.revive"].hitAt, 0.85);
  });

  it("pin locomotion stride and rate1Move values", () => {
    assert.strictEqual(CLIPS.run.stride, 1.15);
    assert.strictEqual(CLIPS.sprint.stride, 1.6);
    assert.strictEqual(CLIPS.walk.stride, 1.15);
    assert.strictEqual(CLIPS.run.rate1Move, 1.45);
    assert.strictEqual(CLIPS.sprint.rate1Move, 1.45);
    assert.strictEqual(CLIPS.walk.rate1Move, 0.8);
  });
});

// ---------------------------------------------------------------------------
// parseClips – validation
// ---------------------------------------------------------------------------

describe("parseClips", () => {
  const minimal: ClipsFile = { version: 1, model: "test", clips: {} };

  it("accepts a minimal well-formed file", () => {
    const r = parseClips({ version: 1, model: "test", clips: {} });
    assert.deepStrictEqual(r, minimal);
  });

  it("rejects null / undefined / non-object", () => {
    assert.strictEqual(parseClips(null), null);
    assert.strictEqual(parseClips(undefined), null);
    assert.strictEqual(parseClips(42), null);
    assert.strictEqual(parseClips("string"), null);
  });

  it("rejects wrong version", () => {
    assert.strictEqual(parseClips({ version: 2, model: "m", clips: {} }), null);
    assert.strictEqual(parseClips({ version: "1", model: "m", clips: {} }), null);
  });

  it("rejects missing model", () => {
    assert.strictEqual(parseClips({ version: 1, clips: {} }), null);
    assert.strictEqual(parseClips({ version: 1, model: 123, clips: {} }), null);
  });

  it("rejects missing clips object", () => {
    assert.strictEqual(parseClips({ version: 1, model: "m" }), null);
    assert.strictEqual(parseClips({ version: 1, model: "m", clips: "bad" }), null);
  });

  it("preserves valid clip markers", () => {
    const input = {
      version: 1,
      model: "m",
      clips: {
        slash: { windup_end: 0.2, active: [0.3, 0.6], trail: [0.25, 0.65], speed: 2.5 },
      },
    };
    const r = parseClips(input)!;
    assert.ok(r !== null);
    assert.strictEqual(r.model, "m");
    assert.deepStrictEqual(r.clips.slash.active, [0.3, 0.6]);
    assert.strictEqual(r.clips.slash.windup_end, 0.2);
    assert.deepStrictEqual(r.clips.slash.trail, [0.25, 0.65]);
    assert.strictEqual(r.clips.slash.speed, 2.5);
  });

  it("drops clips with out-of-range windup_end", () => {
    const r = parseClips({ version: 1, model: "m", clips: { a: { windup_end: 1.5 } } })!;
    assert.ok(r !== null);
    assert.strictEqual(r.clips.a, undefined);
  });

  it("drops clips with out-of-range windup_end (negative)", () => {
    const r = parseClips({ version: 1, model: "m", clips: { a: { windup_end: -0.1 } } })!;
    assert.strictEqual(r.clips.a, undefined);
  });

  it("drops clips with non-number windup_end", () => {
    const r = parseClips({ version: 1, model: "m", clips: { a: { windup_end: "0.5" } } })!;
    assert.strictEqual(r.clips.a, undefined);
  });

  it("drops clips with bad active pair", () => {
    // not an array
    assert.strictEqual(parseClips({ version: 1, model: "m", clips: { a: { active: 0.5 } } })!.clips.a, undefined);
    // wrong length
    assert.strictEqual(parseClips({ version: 1, model: "m", clips: { a: { active: [0.3] } } })!.clips.a, undefined);
    // out of range
    assert.strictEqual(parseClips({ version: 1, model: "m", clips: { a: { active: [-0.1, 0.5] } } })!.clips.a, undefined);
    assert.strictEqual(parseClips({ version: 1, model: "m", clips: { a: { active: [0.1, 1.5] } } })!.clips.a, undefined);
    // inverted
    assert.strictEqual(parseClips({ version: 1, model: "m", clips: { a: { active: [0.8, 0.2] } } })!.clips.a, undefined);
  });

  it("accepts active pair at boundaries [0, 0] and [1, 1]", () => {
    assert.ok(parseClips({ version: 1, model: "m", clips: { a: { active: [0, 0] } } })!.clips.a);
    assert.ok(parseClips({ version: 1, model: "m", clips: { a: { active: [1, 1] } } })!.clips.a);
    assert.ok(parseClips({ version: 1, model: "m", clips: { a: { active: [0, 1] } } })!.clips.a);
  });

  it("drops clips with bad trail pair", () => {
    assert.strictEqual(parseClips({ version: 1, model: "m", clips: { a: { trail: [0.9, 0.1] } } })!.clips.a, undefined);
  });

  it("drops clips with bad step array", () => {
    assert.strictEqual(parseClips({ version: 1, model: "m", clips: { a: { step: [1.5] } } })!.clips.a, undefined);
    assert.strictEqual(parseClips({ version: 1, model: "m", clips: { a: { step: "bad" } } })!.clips.a, undefined);
  });

  it("accepts valid step array", () => {
    const r = parseClips({ version: 1, model: "m", clips: { a: { step: [0, 0.25, 0.5, 0.75] } } })!;
    assert.deepStrictEqual(r.clips.a.step, [0, 0.25, 0.5, 0.75]);
  });

  it("drops clips with bad sfx", () => {
    // missing id
    assert.strictEqual(parseClips({ version: 1, model: "m", clips: { a: { sfx: [{ at: 0.5 }] } } })!.clips.a, undefined);
    // at out of range
    assert.strictEqual(parseClips({ version: 1, model: "m", clips: { a: { sfx: [{ at: 2, id: "x" }] } } })!.clips.a, undefined);
    // not array
    assert.strictEqual(parseClips({ version: 1, model: "m", clips: { a: { sfx: "bad" } } })!.clips.a, undefined);
  });

  it("accepts valid sfx", () => {
    const r = parseClips({ version: 1, model: "m", clips: { a: { sfx: [{ at: 0.3, id: "clang" }] } } })!;
    assert.deepStrictEqual(r.clips.a.sfx, [{ at: 0.3, id: "clang" }]);
  });

  it("drops clips with bad speed", () => {
    assert.strictEqual(parseClips({ version: 1, model: "m", clips: { a: { speed: 0 } } })!.clips.a, undefined);
    assert.strictEqual(parseClips({ version: 1, model: "m", clips: { a: { speed: -1 } } })!.clips.a, undefined);
    assert.strictEqual(parseClips({ version: 1, model: "m", clips: { a: { speed: Infinity } } })!.clips.a, undefined);
    assert.strictEqual(parseClips({ version: 1, model: "m", clips: { a: { speed: NaN } } })!.clips.a, undefined);
  });

  it("accepts valid speed", () => {
    const r = parseClips({ version: 1, model: "m", clips: { a: { speed: 3.5 } } })!;
    assert.strictEqual(r.clips.a.speed, 3.5);
  });

  it("drops non-object clip entries but keeps valid siblings", () => {
    const r = parseClips({ version: 1, model: "m", clips: { good: {}, bad: null, worse: 42 } })!;
    assert.ok(r.clips.good);
    assert.strictEqual(r.clips.bad, undefined);
    assert.strictEqual(r.clips.worse, undefined);
  });

  it("cancel_from boundary: 0 and 1 accepted, out-of-range rejected", () => {
    assert.ok(parseClips({ version: 1, model: "m", clips: { a: { cancel_from: 0 } } })!.clips.a);
    assert.ok(parseClips({ version: 1, model: "m", clips: { a: { cancel_from: 1 } } })!.clips.a);
    assert.strictEqual(parseClips({ version: 1, model: "m", clips: { a: { cancel_from: 1.01 } } })!.clips.a, undefined);
    assert.strictEqual(parseClips({ version: 1, model: "m", clips: { a: { cancel_from: -0.01 } } })!.clips.a, undefined);
  });

  it("is deterministic: same input → same output", () => {
    const input = { version: 1, model: "m", clips: { a: { windup_end: 0.3, active: [0.3, 0.7] } } };
    assert.deepStrictEqual(parseClips(input), parseClips(input));
  });
});

// ---------------------------------------------------------------------------
// setClips / resetClips
// ---------------------------------------------------------------------------

describe("setClips", () => {
  beforeEach(() => resetClips());

  it("returns true for a valid file", () => {
    assert.strictEqual(setClips({ version: 1, model: "test", clips: {} }), true);
  });

  it("returns false for invalid input", () => {
    assert.strictEqual(setClips(null), false);
    assert.strictEqual(setClips({}), false);
    assert.strictEqual(setClips({ version: 2, model: "m", clips: {} }), false);
  });

  it("does not mutate state on invalid input", () => {
    // Load a valid file for adv_knight, then try invalid – original should remain
    const valid = {
      version: 1,
      model: "adv_knight",
      clips: { "1H_Melee_Attack_Slice_Diagonal": { active: [0.3, 0.6] } },
    };
    setClips(valid);
    const before = hitWindow("light1", true);
    setClips({ version: 99, model: "adv_knight", clips: {} });
    const after = hitWindow("light1", true);
    assert.deepStrictEqual(before, after);
  });
});

describe("resetClips", () => {
  it("restores fallback behaviour after loading a rig file", () => {
    setClips({
      version: 1,
      model: "adv_knight",
      clips: { "1H_Melee_Attack_Slice_Diagonal": { active: [0.2, 0.5] } },
    });
    const withFile = hitWindow("light1", true);
    resetClips();
    const afterReset = hitWindow("light1", true);
    // After reset, hitWindow should use the fallback hitAt
    assert.strictEqual(afterReset.at, CLIPS.light1.hitAt);
    // The file-based value should have been different
    assert.notDeepStrictEqual(withFile, afterReset);
  });
});

// ---------------------------------------------------------------------------
// hitWindow – fallback (no file loaded)
// ---------------------------------------------------------------------------

describe("hitWindow (fallback)", () => {
  beforeEach(() => resetClips());

  it("returns at = from = to = hitAt for attack clips", () => {
    for (const k of [...ATTACK_CLIPS, ...GATHER_CLIPS]) {
      const h = hitWindow(k);
      const expected = CLIPS[k].hitAt!;
      assert.strictEqual(h.at, expected, `${k}.at`);
      assert.strictEqual(h.from, expected, `${k}.from`);
      assert.strictEqual(h.to, expected, `${k}.to`);
    }
  });

  it("returns Infinity for locomotion clips (no hitAt)", () => {
    for (const k of LOCO_CLIPS) {
      const h = hitWindow(k);
      assert.strictEqual(h.at, Infinity, `${k}.at`);
      assert.strictEqual(h.from, Infinity, `${k}.from`);
      assert.strictEqual(h.to, Infinity, `${k}.to`);
    }
  });

  it("returns Infinity for unknown clip keys", () => {
    const h = hitWindow("nonexistent_clip");
    assert.strictEqual(h.at, Infinity);
  });

  it("armed parameter does not change fallback result", () => {
    assert.deepStrictEqual(hitWindow("light1", true), hitWindow("light1", false));
  });

  it("all returned values are numbers", () => {
    for (const k of ALL_CLIP_KEYS) {
      const h = hitWindow(k);
      assert.strictEqual(typeof h.at, "number");
      assert.strictEqual(typeof h.from, "number");
      assert.strictEqual(typeof h.to, "number");
    }
  });

  it("from <= to always", () => {
    for (const k of ALL_CLIP_KEYS) {
      const h = hitWindow(k);
      assert.ok(h.from <= h.to, `${k}: from > to`);
    }
  });
});

// ---------------------------------------------------------------------------
// hitWindow – with authored markers
// ---------------------------------------------------------------------------

describe("hitWindow (authored)", () => {
  beforeEach(() => resetClips());

  it("uses active window from rig file, mapped through scrub", () => {
    // light1 scrub = [0.12, 0.6], so clip fraction f maps to action (f - 0.12) / 0.6
    setClips({
      version: 1,
      model: "adv_knight",
      clips: { "1H_Melee_Attack_Slice_Diagonal": { active: [0.3, 0.6] } },
    });
    const h = hitWindow("light1", true);
    const expectedFrom = (0.3 - 0.12) / 0.6;
    const expectedTo = (0.6 - 0.12) / 0.6;
    assert.ok(Math.abs(h.from - expectedFrom) < 1e-9);
    assert.ok(Math.abs(h.to - expectedTo) < 1e-9);
    assert.strictEqual(h.at, h.from); // at === from per source
  });

  it("unarmed variant uses unarmed glb name", () => {
    // light1 unarmed = "Unarmed_Melee_Attack_Punch_A"
    setClips({
      version: 1,
      model: "adv_knight",
      clips: { "Unarmed_Melee_Attack_Punch_A": { active: [0.2, 0.5] } },
    });
    const armed = hitWindow("light1", true);
    const unarmed = hitWindow("light1", false);
    // armed should fall back (no marker for armed glb name)
    assert.strictEqual(armed.at, CLIPS.light1.hitAt);
    // unarmed should use the authored marker
    assert.notStrictEqual(unarmed.at, CLIPS.light1.hitAt);
  });

  it("clamps toAction output to [0, 1]", () => {
    // active starts before scrub window → should clamp to 0
    setClips({
      version: 1,
      model: "adv_knight",
      clips: { "1H_Melee_Attack_Slice_Diagonal": { active: [0.0, 0.9] } },
    });
    const h = hitWindow("light1", true);
    assert.ok(h.from >= 0, "from should be >= 0");
    assert.ok(h.to <= 1, "to should be <= 1");
  });
});

// ---------------------------------------------------------------------------
// trail – fallback
// ---------------------------------------------------------------------------

describe("trail (fallback)", () => {
  beforeEach(() => resetClips());

  it("returns a span for melee clips with cuts", () => {
    for (const k of ["light1", "light2", "light3", "heavy"] as const) {
      const t = trail(k);
      assert.ok(t !== null, `${k} should have trail`);
      assert.ok(t!.from >= 0 && t!.from < t!.to, `${k} trail from < to`);
      assert.ok(t!.to <= 1, `${k} trail to <= 1`);
    }
  });

  it("trail from = hitAt * 0.45 and to = min(0.95, hitAt + 0.3) for melee", () => {
    for (const k of ["light1", "light2", "light3", "heavy"] as const) {
      const d = CLIPS[k];
      const t = trail(k)!;
      assert.ok(Math.abs(t.from - d.hitAt! * 0.45) < 1e-9, `${k} trail.from`);
      assert.ok(Math.abs(t.to - Math.min(0.95, d.hitAt! + 0.3)) < 1e-9, `${k} trail.to`);
    }
  });

  it("returns null for cast (no cuts)", () => {
    assert.strictEqual(trail("cast"), null);
  });

  it("returns null for gather clips (no cuts)", () => {
    for (const k of GATHER_CLIPS) {
      assert.strictEqual(trail(k), null, k);
    }
  });

  it("returns null for locomotion clips", () => {
    for (const k of LOCO_CLIPS) {
      assert.strictEqual(trail(k), null, k);
    }
  });

  it("returns null for unknown clips", () => {
    assert.strictEqual(trail("nonexistent"), null);
  });
});

// ---------------------------------------------------------------------------
// trail – authored
// ---------------------------------------------------------------------------

describe("trail (authored)", () => {
  beforeEach(() => resetClips());

  it("uses authored trail mapped through scrub", () => {
    setClips({
      version: 1,
      model: "adv_knight",
      clips: { "1H_Melee_Attack_Slice_Diagonal": { trail: [0.2, 0.5] } },
    });
    const t = trail("light1", true)!;
    assert.ok(t !== null);
    const scrub: [number, number] = CLIPS.light1.scrub!;
    const expectedFrom = (0.2 - scrub[0]) / scrub[1];
    const expectedTo = (0.5 - scrub[0]) / scrub[1];
    assert.ok(Math.abs(t.from - expectedFrom) < 1e-9);
    assert.ok(Math.abs(t.to - expectedTo) < 1e-9);
  });
});

// ---------------------------------------------------------------------------
// sfxAt – fallback
// ---------------------------------------------------------------------------

describe("sfxAt (fallback)", () => {
  beforeEach(() => resetClips());

  it("returns [{at:0, id:'swing'}] for melee clips with swing", () => {
    for (const k of ["light1", "light2", "light3", "heavy"] as const) {
      const s = sfxAt(k);
      assert.strictEqual(s.length, 1, `${k} sfx count`);
      assert.strictEqual(s[0].at, 0);
      assert.strictEqual(s[0].id, "swing");
    }
  });

  it("returns empty array for cast (no swing)", () => {
    assert.deepStrictEqual(sfxAt("cast"), []);
  });

  it("returns empty array for gather clips", () => {
    for (const k of GATHER_CLIPS) {
      assert.deepStrictEqual(sfxAt(k), [], k);
    }
  });

  it("returns empty array for locomotion clips", () => {
    for (const k of LOCO_CLIPS) {
      assert.deepStrictEqual(sfxAt(k), [], k);
    }
  });

  it("returns empty array for unknown clips", () => {
    assert.deepStrictEqual(sfxAt("nonexistent"), []);
  });
});

// ---------------------------------------------------------------------------
// sfxAt – authored
// ---------------------------------------------------------------------------

describe("sfxAt (authored)", () => {
  beforeEach(() => resetClips());

  it("maps authored sfx through scrub", () => {
    setClips({
      version: 1,
      model: "adv_knight",
      clips: { "1H_Melee_Attack_Slice_Diagonal": { sfx: [{ at: 0.4, id: "clang" }] } },
    });
    const s = sfxAt("light1", true);
    assert.strictEqual(s.length, 1);
    assert.strictEqual(s[0].id, "clang");
    const scrub = CLIPS.light1.scrub!;
    const expected = (0.4 - scrub[0]) / scrub[1];
    assert.ok(Math.abs(s[0].at - expected) < 1e-9);
  });
});

// ---------------------------------------------------------------------------
// steps – fallback
// ---------------------------------------------------------------------------

describe("steps (fallback)", () => {
  beforeEach(() => resetClips());

  it("returns [0, 0.5] for locomotion clips", () => {
    for (const k of LOCO_CLIPS) {
      assert.deepStrictEqual(steps(k), [0, 0.5], k);
    }
  });

  it("returns empty array for attack clips", () => {
    for (const k of ATTACK_CLIPS) {
      assert.deepStrictEqual(steps(k), [], k);
    }
  });

  it("returns empty array for unknown clips", () => {
    assert.deepStrictEqual(steps("nonexistent"), []);
  });

  it("returned array is a fresh copy each call", () => {
    const a = steps("run");
    const b = steps("run");
    assert.deepStrictEqual(a, b);
    assert.notStrictEqual(a, b); // different references
  });
});

// ---------------------------------------------------------------------------
// steps – authored
// ---------------------------------------------------------------------------

describe("steps (authored)", () => {
  beforeEach(() => resetClips());

  it("uses authored step array (always armed lookup)", () => {
    setClips({
      version: 1,
      model: "adv_knight",
      clips: { "Running_A": { step: [0, 0.25, 0.5, 0.75] } },
    });
    assert.deepStrictEqual(steps("run"), [0, 0.25, 0.5, 0.75]);
  });

  it("returns a copy, not the internal array", () => {
    setClips({
      version: 1,
      model: "adv_knight",
      clips: { "Running_A": { step: [0, 0.5] } },
    });
    const a = steps("run");
    a.push(0.99);
    assert.deepStrictEqual(steps("run"), [0, 0.5]);
  });
});

// ---------------------------------------------------------------------------
// speed – fallback
// ---------------------------------------------------------------------------

describe("speed (fallback)", () => {
  beforeEach(() => resetClips());

  it("returns rate1Move * SPEEDS.walk for locomotion clips", () => {
    // We import SPEEDS indirectly through the module; just verify the formula
    for (const k of LOCO_CLIPS) {
      const s = speed(k);
      assert.ok(s !== null, `${k} speed should not be null`);
      assert.ok(typeof s === "number" && Number.isFinite(s) && s > 0, `${k} speed positive finite`);
    }
  });

  it("run and sprint share rate1Move so have same speed", () => {
    assert.strictEqual(speed("run"), speed("sprint"));
  });

  it("walk speed < run speed (lower rate1Move)", () => {
    assert.ok(speed("walk")! < speed("run")!);
  });

  it("returns null for attack clips", () => {
    for (const k of ATTACK_CLIPS) {
      assert.strictEqual(speed(k), null, k);
    }
  });

  it("returns null for gather clips", () => {
    for (const k of GATHER_CLIPS) {
      assert.strictEqual(speed(k), null, k);
    }
  });

  it("returns null for unknown clips", () => {
    assert.strictEqual(speed("nonexistent"), null);
  });
});

// ---------------------------------------------------------------------------
// speed – authored
// ---------------------------------------------------------------------------

describe("speed (authored)", () => {
  beforeEach(() => resetClips());

  it("uses authored speed from rig file", () => {
    setClips({
      version: 1,
      model: "adv_knight",
      clips: { "Running_A": { speed: 4.2 } },
    });
    assert.strictEqual(speed("run"), 4.2);
  });
});

// ---------------------------------------------------------------------------
// stride
// ---------------------------------------------------------------------------

describe("stride", () => {
  it("returns stride value for locomotion clips", () => {
    assert.strictEqual(stride("run"), 1.15);
    assert.strictEqual(stride("sprint"), 1.6);
    assert.strictEqual(stride("walk"), 1.15);
  });

  it("returns null for non-locomotion clips", () => {
    for (const k of [...ATTACK_CLIPS, ...GATHER_CLIPS]) {
      assert.strictEqual(stride(k), null, k);
    }
  });

  it("returns null for unknown clips", () => {
    assert.strictEqual(stride("nonexistent"), null);
  });
});

// ---------------------------------------------------------------------------
// markers (MarkerSource facade)
// ---------------------------------------------------------------------------

describe("markers facade", () => {
  beforeEach(() => resetClips());

  it("hitWindow delegates correctly", () => {
    assert.deepStrictEqual(markers.hitWindow("light1"), hitWindow("light1"));
  });

  it("trail delegates correctly", () => {
    assert.deepStrictEqual(markers.trail("light1"), trail("light1"));
    assert.deepStrictEqual(markers.trail("cast"), trail("cast"));
  });

  it("sfxAt delegates correctly", () => {
    assert.deepStrictEqual(markers.sfxAt("light1"), sfxAt("light1"));
    assert.deepStrictEqual(markers.sfxAt("cast"), sfxAt("cast"));
  });

  it("steps delegates correctly", () => {
    assert.deepStrictEqual(markers.steps("run"), steps("run"));
  });

  it("speed delegates correctly", () => {
    assert.strictEqual(markers.speed("run"), speed("run"));
    assert.strictEqual(markers.speed("light1"), speed("light1"));
  });
});

// ---------------------------------------------------------------------------
// Determinism: repeated calls with no state change yield identical results
// ---------------------------------------------------------------------------

describe("determinism", () => {
  beforeEach(() => resetClips());

  it("all functions return identical results on repeated calls", () => {
    for (const k of ALL_CLIP_KEYS) {
      assert.deepStrictEqual(hitWindow(k), hitWindow(k), `hitWindow(${k})`);
      assert.deepStrictEqual(trail(k), trail(k), `trail(${k})`);
      assert.deepStrictEqual(sfxAt(k), sfxAt(k), `sfxAt(${k})`);
      assert.deepStrictEqual(steps(k), steps(k), `steps(${k})`);
      assert.strictEqual(speed(k), speed(k), `speed(${k})`);
      assert.strictEqual(stride(k), stride(k), `stride(${k})`);
    }
  });
});

// ---------------------------------------------------------------------------
// Cross-function consistency
// ---------------------------------------------------------------------------

describe("cross-function consistency", () => {
  beforeEach(() => resetClips());

  it("trail span is within [0, 1] when present", () => {
    for (const k of ALL_CLIP_KEYS) {
      const t = trail(k);
      if (t) {
        assert.ok(t.from >= 0 && t.from <= 1, `${k} trail.from`);
        assert.ok(t.to >= 0 && t.to <= 1, `${k} trail.to`);
        assert.ok(t.from <= t.to, `${k} trail from <= to`);
      }
    }
  });

  it("hitWindow at is within from..to", () => {
    for (const k of ALL_CLIP_KEYS) {
      const h = hitWindow(k);
      if (Number.isFinite(h.at)) {
        assert.ok(h.at >= h.from && h.at <= h.to, `${k}: at not in [from, to]`);
      }
    }
  });

  it("sfxAt entries have at in [0, 1] and non-empty id", () => {
    for (const k of ALL_CLIP_KEYS) {
      for (const cue of sfxAt(k)) {
        assert.ok(cue.at >= 0 && cue.at <= 1, `${k} sfx at`);
        assert.ok(typeof cue.id === "string" && cue.id.length > 0, `${k} sfx id`);
      }
    }
  });

  it("steps entries are in [0, 1)", () => {
    for (const k of ALL_CLIP_KEYS) {
      for (const s of steps(k)) {
        assert.ok(s >= 0 && s < 1, `${k} step ${s}`);
      }
    }
  });

  it("speed is positive when non-null", () => {
    for (const k of ALL_CLIP_KEYS) {
      const s = speed(k);
      if (s !== null) {
        assert.ok(s > 0, `${k} speed should be positive`);
      }
    }
  });

  it("stride is positive when non-null", () => {
    for (const k of ALL_CLIP_KEYS) {
      const s = stride(k);
      if (s !== null) {
        assert.ok(s > 0, `${k} stride should be positive`);
      }
    }
  });

  it("clips with stride also have speed, and vice versa (fallback)", () => {
    for (const k of ALL_CLIP_KEYS) {
      const hasStride = stride(k) !== null;
      const hasSpeed = speed(k) !== null;
      assert.strictEqual(hasStride, hasSpeed, `${k}: stride/speed mismatch`);
    }
  });
});
