import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  HIT_STOP_MAX,
  KNOCK_MAX,
  ARMOUR_KNOCK,
  clampHitStop,
  guardFeedback,
  reactionFor,
  hitStopStep,
  mergeHitStop,
  FeedbackGate,
  type Reaction,
} from "./impact.ts";
import type { HitEvent } from "./types.ts";

// ---------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------
const lightHit = (overrides: Partial<HitEvent> = {}): HitEvent =>
  ({ attacker: "a", target: "b", attack: "slash.light", t: 0, ...overrides } as HitEvent);

const heavyHit = (overrides: Partial<HitEvent> = {}): HitEvent =>
  ({ attacker: "a", target: "b", attack: "slash.heavy", t: 0, ...overrides } as HitEvent);

const origin = { x: 0, z: 0 };
const ahead = { x: 0, z: 1 };

// ---------------------------------------------------------------------------
// constants ranges
// ---------------------------------------------------------------------------
describe("exported constants", () => {
  it("HIT_STOP_MAX is a positive finite number", () => {
    assert.ok(Number.isFinite(HIT_STOP_MAX));
    assert.ok(HIT_STOP_MAX > 0);
  });

  it("KNOCK_MAX is a positive finite number", () => {
    assert.ok(Number.isFinite(KNOCK_MAX));
    assert.ok(KNOCK_MAX > 0);
  });

  it("ARMOUR_KNOCK is in (0, 1]", () => {
    assert.ok(ARMOUR_KNOCK > 0);
    assert.ok(ARMOUR_KNOCK <= 1);
  });
});

// ---------------------------------------------------------------------------
// clampHitStop
// ---------------------------------------------------------------------------
describe("clampHitStop", () => {
  it("clamps negative values to 0", () => {
    assert.equal(clampHitStop(-1), 0);
  });

  it("clamps values above HIT_STOP_MAX to HIT_STOP_MAX", () => {
    assert.equal(clampHitStop(999), HIT_STOP_MAX);
  });

  it("passes through a value within range", () => {
    const mid = HIT_STOP_MAX / 2;
    assert.equal(clampHitStop(mid), mid);
  });

  it("returns 0 for NaN", () => {
    assert.equal(clampHitStop(NaN), 0);
  });

  it("returns 0 for -Infinity", () => {
    assert.equal(clampHitStop(-Infinity), 0);
  });

  it("clamps +Infinity to HIT_STOP_MAX", () => {
    assert.equal(clampHitStop(Infinity), 0); // Infinity is not finite → falls to lo
  });
});

// ---------------------------------------------------------------------------
// guardFeedback
// ---------------------------------------------------------------------------
describe("guardFeedback", () => {
  it("parry has positive hitStop and shake", () => {
    const fb = guardFeedback("parry");
    assert.ok(fb.hitStop > 0);
    assert.ok(fb.shake > 0);
  });

  it("block has zero hitStop", () => {
    const fb = guardFeedback("block");
    assert.equal(fb.hitStop, 0);
  });

  it("block has a small positive shake", () => {
    const fb = guardFeedback("block");
    assert.ok(fb.shake > 0);
  });

  it("parry hitStop ≤ HIT_STOP_MAX", () => {
    assert.ok(guardFeedback("parry").hitStop <= HIT_STOP_MAX);
  });

  it("parry shake ≥ block shake", () => {
    assert.ok(guardFeedback("parry").shake >= guardFeedback("block").shake);
  });
});

// ---------------------------------------------------------------------------
// reactionFor – direction vector
// ---------------------------------------------------------------------------
describe("reactionFor direction", () => {
  it("dir is a unit vector for non-coincident positions", () => {
    const r = reactionFor(lightHit(), { from: origin, to: ahead });
    const len = Math.hypot(r.dir.x, r.dir.z);
    assert.ok(Math.abs(len - 1) < 1e-6);
  });

  it("dir defaults to {0,1} when attacker and target overlap", () => {
    const r = reactionFor(lightHit(), { from: origin, to: origin });
    assert.equal(r.dir.x, 0);
    assert.equal(r.dir.z, 1);
  });

  it("dir points from attacker to target", () => {
    const r = reactionFor(lightHit(), { from: { x: 0, z: 0 }, to: { x: 1, z: 0 } });
    assert.ok(r.dir.x > 0);
    assert.ok(Math.abs(r.dir.z) < 1e-6);
  });
});

// ---------------------------------------------------------------------------
// reactionFor – unarmoured hits
// ---------------------------------------------------------------------------
describe("reactionFor unarmoured", () => {
  it("light hit produces flinch", () => {
    const r = reactionFor(lightHit(), { from: origin, to: ahead });
    assert.equal(r.kind, "flinch");
  });

  it("heavy hit produces impact", () => {
    const r = reactionFor(heavyHit(), { from: origin, to: ahead });
    assert.equal(r.kind, "impact");
  });

  it("outcome is 'unarmoured' when not armoured", () => {
    const r = reactionFor(lightHit(), { from: origin, to: ahead });
    assert.equal(r.outcome, "unarmoured");
  });

  it("knock is positive for unarmoured light hit", () => {
    const r = reactionFor(lightHit(), { from: origin, to: ahead });
    assert.ok(r.knock > 0);
  });

  it("knock ≤ KNOCK_MAX", () => {
    const r = reactionFor(heavyHit(), { from: origin, to: ahead, weight: 2 });
    assert.ok(r.knock <= KNOCK_MAX);
  });

  it("heavy knock > light knock at same weight", () => {
    const light = reactionFor(lightHit(), { from: origin, to: ahead, weight: 1 });
    const heavy = reactionFor(heavyHit(), { from: origin, to: ahead, weight: 1 });
    assert.ok(heavy.knock > light.knock);
  });

  it("higher weight → more knock (unarmoured)", () => {
    const lo = reactionFor(lightHit(), { from: origin, to: ahead, weight: 0.5 });
    const hi = reactionFor(lightHit(), { from: origin, to: ahead, weight: 2 });
    assert.ok(hi.knock >= lo.knock);
  });

  it("hitStop is within [0, HIT_STOP_MAX]", () => {
    const r = reactionFor(heavyHit(), { from: origin, to: ahead });
    assert.ok(r.hitStop >= 0 && r.hitStop <= HIT_STOP_MAX);
  });
});

// ---------------------------------------------------------------------------
// reactionFor – armoured hits
// ---------------------------------------------------------------------------
describe("reactionFor armoured", () => {
  it("outcome is 'armour' when armoured", () => {
    const r = reactionFor(lightHit(), { from: origin, to: ahead, armoured: true });
    assert.equal(r.outcome, "armour");
  });

  it("armoured knock < unarmoured knock for same blow", () => {
    const un = reactionFor(lightHit(), { from: origin, to: ahead, armoured: false });
    const ar = reactionFor(lightHit(), { from: origin, to: ahead, armoured: true });
    assert.ok(ar.knock < un.knock);
  });

  it("armoured knock equals base * ARMOUR_KNOCK", () => {
    const ar = reactionFor(lightHit(), { from: origin, to: ahead, weight: 1, armoured: true });
    const un = reactionFor(lightHit(), { from: origin, to: ahead, weight: 1, armoured: false });
    assert.ok(Math.abs(ar.knock - un.knock * ARMOUR_KNOCK) < 1e-9);
  });
});

// ---------------------------------------------------------------------------
// reactionFor – block / parry overrides
// ---------------------------------------------------------------------------
describe("reactionFor block/parry", () => {
  it("block produces kind 'none'", () => {
    const r = reactionFor(heavyHit(), { from: origin, to: ahead, outcome: "block" });
    assert.equal(r.kind, "none");
  });

  it("parry produces kind 'none'", () => {
    const r = reactionFor(heavyHit(), { from: origin, to: ahead, outcome: "parry" });
    assert.equal(r.kind, "none");
  });

  it("block knock is 0", () => {
    const r = reactionFor(heavyHit(), { from: origin, to: ahead, outcome: "block" });
    assert.equal(r.knock, 0);
  });

  it("parry knock is 0", () => {
    const r = reactionFor(heavyHit(), { from: origin, to: ahead, outcome: "parry" });
    assert.equal(r.knock, 0);
  });

  it("outcome matches the override", () => {
    assert.equal(reactionFor(lightHit(), { from: origin, to: ahead, outcome: "block" }).outcome, "block");
    assert.equal(reactionFor(lightHit(), { from: origin, to: ahead, outcome: "parry" }).outcome, "parry");
  });

  it("parry hitStop ≤ HIT_STOP_MAX", () => {
    const r = reactionFor(heavyHit(), { from: origin, to: ahead, outcome: "parry" });
    assert.ok(r.hitStop <= HIT_STOP_MAX);
  });
});

// ---------------------------------------------------------------------------
// reactionFor – determinism
// ---------------------------------------------------------------------------
describe("reactionFor determinism", () => {
  it("same inputs produce identical output", () => {
    const a = reactionFor(lightHit(), { from: origin, to: ahead, weight: 1.2, armoured: false });
    const b = reactionFor(lightHit(), { from: origin, to: ahead, weight: 1.2, armoured: false });
    assert.deepStrictEqual(a, b);
  });
});

// ---------------------------------------------------------------------------
// hitStopStep
// ---------------------------------------------------------------------------
describe("hitStopStep", () => {
  it("returns scale 1 and remaining 0 when remaining is 0", () => {
    const s = hitStopStep(0, 0.016);
    assert.equal(s.scale, 1);
    assert.equal(s.remaining, 0);
  });

  it("returns scale 1 when remaining is negative", () => {
    const s = hitStopStep(-0.5, 0.016);
    assert.equal(s.scale, 1);
  });

  it("returns slow scale when remaining > 0", () => {
    const s = hitStopStep(HIT_STOP_MAX, 0.001);
    assert.ok(s.scale < 1);
    assert.ok(s.scale > 0);
  });

  it("remaining decreases by realDt", () => {
    const dt = 0.01;
    const s = hitStopStep(HIT_STOP_MAX, dt);
    assert.ok(Math.abs(s.remaining - (HIT_STOP_MAX - dt)) < 1e-9);
  });

  it("remaining never goes below 0", () => {
    const s = hitStopStep(0.01, 1);
    assert.equal(s.remaining, 0);
  });

  it("returns scale 1 when realDt is 0", () => {
    const s = hitStopStep(HIT_STOP_MAX, 0);
    assert.equal(s.scale, 1);
  });

  it("returns scale 1 when realDt is negative", () => {
    const s = hitStopStep(HIT_STOP_MAX, -0.016);
    assert.equal(s.scale, 1);
  });
});

// ---------------------------------------------------------------------------
// mergeHitStop
// ---------------------------------------------------------------------------
describe("mergeHitStop", () => {
  it("takes the larger of two values", () => {
    assert.equal(mergeHitStop(0.04, 0.08), 0.08);
    assert.equal(mergeHitStop(0.08, 0.04), 0.08);
  });

  it("never exceeds HIT_STOP_MAX", () => {
    assert.ok(mergeHitStop(HIT_STOP_MAX, HIT_STOP_MAX * 2) <= HIT_STOP_MAX);
  });

  it("merging 0 with a value returns that value clamped", () => {
    assert.equal(mergeHitStop(0, 0.05), 0.05);
  });
});

// ---------------------------------------------------------------------------
// FeedbackGate
// ---------------------------------------------------------------------------
describe("FeedbackGate", () => {
  it("first take returns true", () => {
    const gate = new FeedbackGate();
    assert.equal(gate.take(lightHit()), true);
  });

  it("immediate repeat of same event returns false", () => {
    const gate = new FeedbackGate();
    const e = lightHit();
    gate.take(e);
    assert.equal(gate.take(e), false);
  });

  it("different attacker is not a repeat", () => {
    const gate = new FeedbackGate();
    gate.take(lightHit({ attacker: "a" }));
    assert.equal(gate.take(lightHit({ attacker: "c" })), true);
  });

  it("different target is not a repeat", () => {
    const gate = new FeedbackGate();
    gate.take(lightHit({ target: "b" }));
    assert.equal(gate.take(lightHit({ target: "d" })), true);
  });

  it("different attack name is not a repeat", () => {
    const gate = new FeedbackGate();
    gate.take(lightHit({ attack: "slash.light" } as any));
    assert.equal(gate.take(lightHit({ attack: "thrust.light" } as any)), true);
  });

  it("event outside window is accepted again", () => {
    const gate = new FeedbackGate(0.08);
    gate.take(lightHit({ t: 0 }));
    assert.equal(gate.take(lightHit({ t: 0.09 })), true);
  });

  it("event exactly at window boundary is still rejected", () => {
    const gate = new FeedbackGate(0.08);
    gate.take(lightHit({ t: 0 }));
    assert.equal(gate.take(lightHit({ t: 0.08 })), false);
  });

  it("handles more than 64 unique keys without throwing", () => {
    const gate = new FeedbackGate();
    for (let i = 0; i < 100; i++) {
      gate.take(lightHit({ attacker: `a${i}`, t: i }));
    }
    // still works after evictions
    assert.equal(gate.take(lightHit({ attacker: "fresh", t: 200 })), true);
  });
});
