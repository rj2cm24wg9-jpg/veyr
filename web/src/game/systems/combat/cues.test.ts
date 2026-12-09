import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resetClips, setClips } from "../../engine/anim/markers.ts";
import { cuesDue, hitFeedback, isSwing, stepIndex, strideFor, swingHit, trailOn } from "./cues.ts";
import { isHitEvent } from "./types.ts";

const ev = (slot: "light1" | "light2" | "light3" | "heavy", family = "sword") =>
  swingHit({ attacker: "c1", target: "wolf_3", family, slot, t: 12.5, at: { x: 1, y: 1.2, z: 2 }, dmg: 17 });

test("a connecting swing becomes a valid HitEvent named <family>.<slot>", () => {
  const e = ev("light2");
  assert.equal(e.attack, "sword.light2");
  assert.ok(isHitEvent(e));
  assert.equal(ev("heavy", "").attack, "fists.heavy");
  assert.equal(ev("light3", "mace").attack, "mace.light3");
  // damage is before armour and never negative; poise waits for CB-03
  const neg = swingHit({ attacker: "c1", target: "x", family: "axe", slot: "heavy", t: -1, at: { x: 0, y: 0, z: 0 }, dmg: -4 });
  assert.equal(neg.dmg, 0);
  assert.equal(neg.t, 0);
  assert.equal(neg.poise, 0);
  assert.ok(isHitEvent(neg));
});

test("hit feedback is exactly what Game.ts showed before CB-00", () => {
  for (const slot of ["light1", "light2"] as const) {
    assert.deepEqual(hitFeedback(ev(slot)), { sparks: [8, 4], floater: "dmg", burst: null, hitStop: 0.055, shake: 0.1 });
  }
  assert.deepEqual(hitFeedback(ev("light3")), { sparks: [8, 4], floater: "crit", burst: null, hitStop: 0.055, shake: 0.1 });
  assert.deepEqual(hitFeedback(ev("heavy")), { sparks: [14, 6], floater: "crit", burst: null, hitStop: 0.09, shake: 0.22 });
  assert.deepEqual(hitFeedback(ev("light1"), { crit: true }).burst, [16, 0xfff2a0]);
  assert.deepEqual(hitFeedback(ev("light1"), { open: true }).burst, [10, 0xffb070]);
  assert.equal(hitFeedback(ev("light1"), { open: true }).floater, "crit");
});

test("the trail draws in today's window with no clips file, and follows an authored one", () => {
  resetClips();
  // light1: hitAt 0.36 → (0.162, 0.66)
  assert.equal(trailOn("light1", 0.1), false);
  assert.equal(trailOn("light1", 0.2), true);
  assert.equal(trailOn("light1", 0.65), true);
  assert.equal(trailOn("light1", 0.7), false);
  assert.equal(trailOn("cast", 0.3), false);
  setClips({ version: 1, model: "adv_knight", clips: { "1H_Melee_Attack_Slice_Diagonal": { trail: [0.6, 0.66] } } });
  // scrub [0.12, 0.6]: 0.6 → 0.8, 0.66 → 0.9
  assert.equal(trailOn("light1", 0.5), false);
  assert.equal(trailOn("light1", 0.85), true);
  resetClips();
});

test("the swing sound plays once at the start, and an authored cue plays once when its time passes", () => {
  resetClips();
  assert.deepEqual(cuesDue("light1", -1, 0).map((c) => c.id), ["swing"]);
  assert.deepEqual(cuesDue("light1", 0, 0.1), []);
  assert.deepEqual(cuesDue("light1", 0.1, 0.5), []);
  assert.deepEqual(cuesDue("cast", -1, 0), []);
  setClips({ version: 1, model: "adv_knight", clips: { "2H_Melee_Attack_Chop": { sfx: [{ at: 0.38, id: "swing" }] } } });
  // scrub [0.2, 0.6]: 0.38 → 0.3
  assert.deepEqual(cuesDue("heavy", -1, 0), []);
  let fired = 0;
  for (let f = 0; f < 1; f += 0.05) fired += cuesDue("heavy", f, f + 0.05).length;
  assert.equal(fired, 1);
  resetClips();
});

test("footsteps fall where they did before CB-00: every half loop, at the same stride", () => {
  resetClips();
  assert.equal(strideFor(false), 1.15);
  assert.equal(strideFor(true), 1.6);
  // the old rule: a step whenever floor(phase / PI) changed, phase in radians (2 PI a loop)
  for (const sprint of [false, true]) {
    let old = 0, now = stepIndex(0, sprint), oldSteps = 0, newSteps = 0;
    for (let phase = 0; phase < 40; phase += 0.137) {
      const o = Math.floor(phase / Math.PI);
      if (o !== old) { old = o; oldSteps++; }
      const n = stepIndex(phase / (2 * Math.PI), sprint);
      if (n !== now) { now = n; newSteps++; }
      assert.equal(oldSteps, newSteps, `phase ${phase}`);
    }
  }
  assert.equal(isSwing("heavy"), true);
  assert.equal(isSwing("cast"), false);
});

test("Game.ts reads trail, swing sound, footsteps and hit feedback through the contract", () => {
  const src = readFileSync(new URL("../../Game.ts", import.meta.url), "utf8");
  assert.ok(src.includes("trailOn(P.action"), "trail via markers");
  assert.ok(!/P\.hitAt \* 0\.45/.test(src), "no inline trail window");
  assert.ok(src.includes("cuesDue(P.action"), "swing sound via markers");
  assert.ok(!/\(P\.sprint \? 1\.6 : 1\.15\)/.test(src), "no inline stride");
  assert.ok(src.includes("stepIndex("), "footsteps via markers");
  assert.ok(src.includes("swingHit(") && src.includes("hitFeedback("), "hits become HitEvents");
  assert.ok(!/hitStop = heavy \? 0\.09 : 0\.055/.test(src), "no inline hit-stop");
});
