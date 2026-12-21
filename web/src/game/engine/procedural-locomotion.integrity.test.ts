import test from 'node:test';
import assert from 'node:assert/strict';

import {
  gaitCadence,
  advanceHumanGait,
  LEG_LENGTH,
  strideAmp,
  newGait,
  stepGait,
  swingKeys,
} from './procedural-locomotion.ts';

// ---------------------------------------------------------------------------
// gaitCadence
// ---------------------------------------------------------------------------

test('gaitCadence – baseline at zero speed', () => {
  assert.equal(gaitCadence(0, false), 1.65);
});

test('gaitCadence – walk plateau at 1.7 m/s', () => {
  // walk clamped to 1, run still 0 → 1.65 + 0.8
  assert.equal(gaitCadence(1.7, false), 1.65 + 0.8);
});

test('gaitCadence – full run at 3.1 m/s', () => {
  // walk=1, run=1 → 1.65 + 0.8 + 1.3
  assert.equal(gaitCadence(3.1, false), 1.65 + 0.8 + 1.3);
});

test('gaitCadence – monotonically non-decreasing with speed', () => {
  let prev = gaitCadence(0, false);
  for (let s = 0.1; s <= 5; s += 0.1) {
    const cur = gaitCadence(s, false);
    assert.ok(cur >= prev, `cadence decreased at speed ${s.toFixed(1)}`);
    prev = cur;
  }
});

test('gaitCadence – sprint adds 0.35', () => {
  for (const s of [0, 1, 2, 3, 4]) {
    assert.ok(
      Math.abs(gaitCadence(s, true) - gaitCadence(s, false) - 0.35) < 1e-9,
      `sprint delta wrong at speed ${s}`,
    );
  }
});

// ---------------------------------------------------------------------------
// strideAmp
// ---------------------------------------------------------------------------

test('strideAmp – zero at zero speed', () => {
  assert.equal(strideAmp(0, false), 0);
});

test('strideAmp – monotonically non-decreasing with speed', () => {
  let prev = strideAmp(0, false);
  for (let s = 0.1; s <= 5; s += 0.1) {
    const cur = strideAmp(s, false);
    assert.ok(cur >= prev - 1e-12, `strideAmp decreased at speed ${s.toFixed(1)}`);
    prev = cur;
  }
});

test('strideAmp – sprint produces smaller amplitude (higher cadence → shorter step)', () => {
  // At moderate+ speeds the higher cadence from sprint shortens the step
  for (const s of [2, 3, 4]) {
    assert.ok(
      strideAmp(s, true) <= strideAmp(s, false) + 1e-12,
      `sprint amp should be ≤ non-sprint at speed ${s}`,
    );
  }
});

test('strideAmp – capped at 0.75', () => {
  assert.ok(strideAmp(100, false) <= 0.75);
});

// ---------------------------------------------------------------------------
// advanceHumanGait
// ---------------------------------------------------------------------------

test('advanceHumanGait – returns same phase when speed < 0.05', () => {
  assert.equal(advanceHumanGait(1.23, 0.04, false, 1), 1.23);
  assert.equal(advanceHumanGait(1.23, 0, true, 1), 1.23);
});

test('advanceHumanGait – advances by dt * cadence * π', () => {
  const phase = 0.5;
  const speed = 2;
  const dt = 0.016;
  const expected = phase + dt * gaitCadence(speed, false) * Math.PI;
  assert.equal(advanceHumanGait(phase, speed, false, dt), expected);
});

test('advanceHumanGait – sprint flag forwarded to cadence', () => {
  const phase = 0;
  const speed = 3;
  const dt = 0.016;
  const noSprint = advanceHumanGait(phase, speed, false, dt);
  const sprint = advanceHumanGait(phase, speed, true, dt);
  assert.ok(sprint > noSprint, 'sprint should advance phase faster');
});

// ---------------------------------------------------------------------------
// LEG_LENGTH
// ---------------------------------------------------------------------------

test('LEG_LENGTH is 0.92', () => {
  assert.equal(LEG_LENGTH, 0.92);
});

// ---------------------------------------------------------------------------
// newGait
// ---------------------------------------------------------------------------

test('newGait – default values', () => {
  const g = newGait();
  assert.equal(g.speed, 0);
  assert.equal(g.yaw, 0);
  assert.equal(g.lean, 0);
  assert.equal(g.bank, 0);
  assert.equal(g.brake, 0);
  assert.equal(g.primed, false);
});

// ---------------------------------------------------------------------------
// stepGait
// ---------------------------------------------------------------------------

test('stepGait – primes on first call without mutating lean/bank/brake', () => {
  const g = newGait();
  stepGait(g, 2, 0, 0.016);
  assert.equal(g.primed, true);
  assert.equal(g.lean, 0);
  assert.equal(g.bank, 0);
  assert.equal(g.brake, 0);
  assert.equal(g.speed, 2);
});

test('stepGait – positive lean on acceleration', () => {
  const g = newGait();
  stepGait(g, 0, 0, 0.016); // prime
  stepGait(g, 3, 0, 0.016); // accelerate
  assert.ok(g.lean > 0, 'lean should be positive when accelerating');
});

test('stepGait – negative lean on deceleration', () => {
  const g = newGait();
  stepGait(g, 5, 0, 0.016); // prime at high speed
  stepGait(g, 0, 0, 0.016); // hard brake
  assert.ok(g.lean < 0, 'lean should be negative when decelerating');
});

test('stepGait – bank responds to turning', () => {
  const g = newGait();
  stepGait(g, 3, 0, 0.016); // prime
  stepGait(g, 3, 1, 0.016); // turn right
  // bank = clamp(-turn * 0.03 * min(1, speed/3), -0.18, 0.18) blended
  // turn > 0 → bank target < 0
  assert.ok(g.bank < 0, 'bank should be negative for positive yaw turn');
});

test('stepGait – brake triggers on hard stop from high speed', () => {
  const g = newGait();
  stepGait(g, 4, 0, 0.016); // prime at high speed (>1.5)
  // Need accel < -20: (0 - 4)/0.016 = -250, well below -20
  stepGait(g, 0, 0, 0.016);
  assert.ok(g.brake > 0, 'brake should trigger on hard stop');
});

test('stepGait – brake decays over time when not re-triggered', () => {
  const g = newGait();
  stepGait(g, 4, 0, 0.016);
  stepGait(g, 0, 0, 0.016); // trigger brake
  const brakeAfterTrigger = g.brake;
  // Advance several frames at zero speed (accel = 0, not < -20, speed < 1.5)
  for (let i = 0; i < 30; i++) stepGait(g, 0, 0, 0.016);
  assert.ok(g.brake < brakeAfterTrigger, 'brake should decay');
});

test('stepGait – dt <= 0 returns state unchanged', () => {
  const g = newGait();
  g.primed = true;
  g.lean = 0.05;
  const before = { ...g };
  stepGait(g, 5, 1, 0);
  assert.equal(g.lean, before.lean);
  assert.equal(g.bank, before.bank);
});

// ---------------------------------------------------------------------------
// swingKeys
// ---------------------------------------------------------------------------

test('swingKeys – w/s/r all in [0,1] across full range (no hitAt)', () => {
  for (let at = 0; at <= 1; at += 0.01) {
    const { w, s, r } = swingKeys(at, 0.4);
    assert.ok(w >= -1e-9 && w <= 1 + 1e-9, `w out of range at ${at}`);
    assert.ok(s >= -1e-9 && s <= 1 + 1e-9, `s out of range at ${at}`);
    assert.ok(r >= -1e-9 && r <= 1 + 1e-9, `r out of range at ${at}`);
  }
});

test('swingKeys – at=0 all weights zero', () => {
  const { w, s, r } = swingKeys(0, 0.4);
  assert.equal(w, 0);
  assert.equal(s, 0);
  assert.equal(r, 0);
});

test('swingKeys – at=1 w is 1 (no hitAt)', () => {
  const { w } = swingKeys(1, 0.4);
  assert.equal(w, 1);
});

test('swingKeys – w/s/r all in [0,1] across full range (with hitAt)', () => {
  for (let at = 0; at <= 1; at += 0.01) {
    const { w, s, r } = swingKeys(at, 0.4, 0.6);
    assert.ok(w >= -1e-9 && w <= 1 + 1e-9, `w out of range at ${at}`);
    assert.ok(s >= -1e-9 && s <= 1 + 1e-9, `s out of range at ${at}`);
    assert.ok(r >= -1e-9 && r <= 1 + 1e-9, `r out of range at ${at}`);
  }
});

test('swingKeys – strike reaches 1 at hitAt', () => {
  const { s } = swingKeys(0.6, 0.4, 0.6);
  assert.equal(s, 1);
});

test('swingKeys – wind-up complete before hitAt', () => {
  const { w } = swingKeys(0.6, 0.4, 0.6);
  assert.equal(w, 1);
});

test('swingKeys – hitAt outside (0.05, 0.95) falls back to split path', () => {
  // hitAt = 0.02 is ≤ 0.05, so the non-hitAt branch is used
  const a = swingKeys(0.5, 0.4, 0.02);
  const b = swingKeys(0.5, 0.4);
  assert.equal(a.w, b.w);
  assert.equal(a.s, b.s);
  assert.equal(a.r, b.r);
});

test('swingKeys – w monotonically non-decreasing (no hitAt)', () => {
  let prev = 0;
  for (let at = 0; at <= 1; at += 0.01) {
    const { w } = swingKeys(at, 0.4);
    assert.ok(w >= prev - 1e-9, `w decreased at ${at}`);
    prev = w;
  }
});

test('swingKeys – w monotonically non-decreasing (with hitAt)', () => {
  let prev = 0;
  for (let at = 0; at <= 1; at += 0.01) {
    const { w } = swingKeys(at, 0.4, 0.6);
    assert.ok(w >= prev - 1e-9, `w decreased at ${at}`);
    prev = w;
  }
});
