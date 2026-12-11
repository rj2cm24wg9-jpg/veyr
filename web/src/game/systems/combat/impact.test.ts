import test from "node:test";
import assert from "node:assert/strict";
import { swingHit } from "./cues.ts";
import { ARMOUR_KNOCK, FeedbackGate, HIT_STOP_MAX, KNOCK_MAX, clampHitStop, guardFeedback, hitStopStep, mergeHitStop, reactionFor } from "./impact.ts";

const ev = (slot: "light1" | "light2" | "light3" | "heavy", t = 5) => swingHit({ attacker: "c1", target: "wolf_1", family: "sword", slot, t, at: { x: 0, y: 1, z: 1 }, dmg: 17 });
const pos = { from: { x: 0, z: 0 }, to: { x: 0, z: 2 } };

test("a hit reacts in the blow's direction: light flinches, heavy impacts, heavier weapons push further", () => {
  const l = reactionFor(ev("light1"), pos), h = reactionFor(ev("heavy"), pos);
  assert.equal(l.kind, "flinch");
  assert.equal(h.kind, "impact");
  assert.deepEqual(l.dir, { x: 0, z: 1 });
  assert.ok(h.knock > l.knock && l.knock > 0);
  assert.ok(reactionFor(ev("heavy"), { ...pos, weight: 2 }).knock > h.knock);
  assert.ok(reactionFor(ev("heavy"), { ...pos, weight: 99 }).knock <= KNOCK_MAX);
  assert.deepEqual(reactionFor(ev("light1"), { from: { x: 1, z: 1 }, to: { x: 1, z: 1 } }).dir, { x: 0, z: 1 }); // same spot: safe
});

test("armoured foes are not shoved and use the armour family", () => {
  const bare = reactionFor(ev("heavy"), pos), armoured = reactionFor(ev("heavy"), { ...pos, armoured: true });
  assert.equal(bare.outcome, "unarmoured");
  assert.equal(armoured.outcome, "armour");
  assert.ok(armoured.knock <= bare.knock * ARMOUR_KNOCK + 1e-9);
  assert.equal(armoured.kind, "impact");
});

test("a blocked or parried attack produces no damage reaction", () => {
  for (const outcome of ["block", "parry"] as const) {
    const r = reactionFor(ev("heavy"), { ...pos, outcome, armoured: true });
    assert.equal(r.kind, "none");
    assert.equal(r.knock, 0);
    assert.equal(r.outcome, outcome);
    assert.deepEqual({ hitStop: r.hitStop, shake: r.shake }, guardFeedback(outcome));
  }
});

test("duplicate hit events produce feedback once", () => {
  const g = new FeedbackGate();
  const e = ev("light1", 10);
  assert.equal(g.take(e), true);
  assert.equal(g.take({ ...e }), false);
  assert.equal(g.take({ ...e, t: 10.05 }), false);
  assert.equal(g.take({ ...e, t: 10.5 }), true); // a genuinely later blow
  assert.equal(g.take({ ...e, target: "wolf_2" }), true); // another foe
  for (let i = 0; i < 200; i++) g.take({ ...e, target: "x" + i, t: 20 });
});

test("hit-stop stays within limits, is local, and ends", () => {
  assert.equal(clampHitStop(5), HIT_STOP_MAX);
  assert.equal(clampHitStop(-1), 0);
  assert.equal(clampHitStop(NaN), 0);
  assert.equal(mergeHitStop(0.1, 0.5), HIT_STOP_MAX);
  for (const s of ["light1", "light2", "light3", "heavy"] as const) assert.ok(reactionFor(ev(s), pos).hitStop <= HIT_STOP_MAX);
  let rem = 5, real = 0;
  for (let i = 0; i < 100 && rem > 0; i++) { const st = hitStopStep(rem, 1 / 60); assert.ok(st.scale > 0 && st.scale <= 1); rem = st.remaining; real += 1 / 60; }
  assert.equal(rem, 0);
  assert.ok(real <= HIT_STOP_MAX + 1 / 60);
  assert.deepEqual(hitStopStep(0, 1 / 60), { scale: 1, remaining: 0 });
});

test("damage and the hit event are untouched; the existing feedback numbers still hold", () => {
  const e = Object.freeze(ev("heavy"));
  const before = JSON.stringify(e);
  reactionFor(e, pos); reactionFor(e, { ...pos, armoured: true }); reactionFor(e, { ...pos, outcome: "block" });
  assert.equal(JSON.stringify(e), before);
  assert.equal(e.dmg, 17);
  const r = reactionFor(ev("heavy"), pos);
  assert.equal(r.hitStop, 0.09);
  assert.equal(r.shake, 0.22);
  assert.equal(reactionFor(ev("light1"), pos).hitStop, 0.055);
});

test("guard feedback keeps the parry numbers Game.ts already used and a block never freezes the frame", () => {
  assert.deepEqual(guardFeedback("parry"), { hitStop: 0.12, shake: 0.15 });
  assert.equal(guardFeedback("block").hitStop, 0);
  assert.ok(guardFeedback("parry").hitStop <= HIT_STOP_MAX);
});
