import test from "node:test";
import assert from "node:assert/strict";
import { advanceHumanGait, gaitCadence, LEG_LENGTH, newGait, stepGait, strideAmp, swingKeys } from "./procedural-locomotion.ts";
import { hitWindow, resetClips } from "./anim/markers.ts";

test("the phase gait is unchanged: advance is cadence · π per second, still at rest", () => {
  assert.equal(advanceHumanGait(1, 0.01, false, 0.1), 1);
  assert.ok(Math.abs(advanceHumanGait(0, 4.2, false, 0.5) - 0.5 * gaitCadence(4.2, false) * Math.PI) < 1e-12);
  assert.ok(gaitCadence(4.2, true) > gaitCadence(4.2, false));
  // a NaN speed/dt must not poison the phase for every later frame
  assert.equal(advanceHumanGait(1, NaN, false, 0.1), 1);
  assert.equal(advanceHumanGait(1, 4.2, false, NaN), 1);
  assert.equal(strideAmp(NaN, false), 0);
});

test("foot planting: the stance foot's ground speed equals the body's", () => {
  for (const [speed, sprint] of [[2.5, false], [4.2, false], [6.4, true]] as const) {
    const a = strideAmp(speed, sprint);
    const step = speed / gaitCadence(speed, sprint);
    if (a < 0.75) assert.ok(Math.abs(2 * LEG_LENGTH * Math.sin(a) - step) < 1e-9, `${speed}: foot travel ${2 * LEG_LENGTH * Math.sin(a)} vs step ${step}`);
    else assert.ok(2 * LEG_LENGTH * Math.sin(a) <= step + 1e-9, "a clamped swing never overstrides");
  }
  assert.equal(strideAmp(0, false), 0);
  assert.ok(strideAmp(0.4, false) < strideAmp(2, false), "fades in from rest");
  assert.ok(strideAmp(6.4, true) >= strideAmp(2.5, false), "longer strides at speed");
});

test("start, stop and turn blends", () => {
  const s = newGait();
  stepGait(s, 0, 0, 1 / 60);
  // push off: leans forward
  for (let i = 0; i < 6; i++) stepGait(s, Math.min(4.2, (i + 1) * 0.5), 0, 1 / 60);
  assert.ok(s.lean > 0.03, `lean ${s.lean}`);
  assert.equal(s.brake, 0);
  // cruise settles the lean
  for (let i = 0; i < 120; i++) stepGait(s, 4.2, 0, 1 / 60);
  assert.ok(Math.abs(s.lean) < 0.005);
  // hard stop: sits back and kicks the brake, which decays
  stepGait(s, 2.0, 0, 1 / 60);
  assert.ok(s.brake > 0.5 && s.lean < 0, `brake ${s.brake} lean ${s.lean}`);
  for (let i = 0; i < 60; i++) stepGait(s, 0, 0, 1 / 60);
  assert.equal(s.brake, 0);
  // turning at speed banks, opposite ways for opposite turns, none standing still
  const l = newGait(), r = newGait(), z = newGait();
  for (const g of [l, r, z]) stepGait(g, g === z ? 0 : 4.2, 0, 1 / 60);
  for (let i = 1; i <= 20; i++) { stepGait(l, 4.2, i * 0.1, 1 / 60); stepGait(r, 4.2, -i * 0.1, 1 / 60); stepGait(z, 0, i * 0.1, 1 / 60); }
  assert.ok(l.bank < -0.02 && r.bank > 0.02 && Math.abs(z.bank) < 1e-9, `${l.bank} ${r.bank} ${z.bank}`);
  assert.ok(Math.abs(newGait().lean) === 0 && stepGait(newGait(), 3, 1, 0).primed === false, "first frame only primes");
  // one NaN frame must not poison lean/bank/brake for every later frame
  const n = newGait();
  stepGait(n, NaN, 0, 1 / 60);
  assert.equal(n.primed, false, "a NaN speed does not prime the state");
  stepGait(n, 4.2, 0, 1 / 60);
  stepGait(n, NaN, NaN, NaN);
  stepGait(n, 4.2, 0.1, 1 / 60);
  assert.ok(Number.isFinite(n.lean) && Number.isFinite(n.bank) && Number.isFinite(n.brake), `${n.lean} ${n.bank} ${n.brake}`);
});

test("attack keys: without hitAt the curve is the original", () => {
  for (const at of [0, 0.15, 0.3, 0.5, 0.74, 1]) {
    const k = swingKeys(at, 0.3);
    const exp = at < 0.3 ? { w: ((x) => x * x * (3 - 2 * x))(at / 0.3), s: 0 } : { w: 1, s: ((x) => x * x * (3 - 2 * x))(Math.min(1, ((at - 0.3) / 0.7) * 1.6)) };
    assert.ok(Math.abs(k.w - exp.w) < 1e-12 && Math.abs(k.s - exp.s) < 1e-12, String(at));
  }
});

test("attack keys: the strike peaks exactly at every combat hit moment", () => {
  resetClips();
  for (const [clip, armed] of [["light1", true], ["light2", true], ["light3", true], ["heavy", true], ["light1", false], ["gather.mine", true]] as const) {
    const h = hitWindow(clip, armed).at;
    assert.ok(h > 0 && h < 1, clip);
    assert.ok(swingKeys(h * 0.5, 0.3, h).s < 0.2, `${clip}: still winding up at half`);
    assert.ok(swingKeys(h * 0.9, 0.3, h).s < 1, `${clip}: not yet there before the blow`);
    assert.equal(swingKeys(h, 0.3, h).s, 1, `${clip}: at the blow`);
    assert.equal(swingKeys(h + 0.02, 0.3, h).s, 1);
    assert.ok(swingKeys(1, 0.3, h).r > 0.9, `${clip}: recovered by the end`);
    // continuous across the boundaries
    for (const b of [h * 0.7, h]) assert.ok(Math.abs(swingKeys(b + 1e-9, 0.3, h).s - swingKeys(b - 1e-9, 0.3, h).s) < 1e-6);
  }
  // legacy curve peaks far later than the hit: the mismatch this retiming removes
  assert.ok(swingKeys(0.36, 0.3).s < 0.2);
});
