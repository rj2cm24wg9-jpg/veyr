import { test } from "node:test";
import assert from "node:assert/strict";
import { FLASH_TIME, Lanes, flashLevel, matterOf, struckLook } from "./struck.ts";

test("flesh, plate and a guard are told apart", () => {
  const flesh = struckLook({ matter: matterOf("bandit") });
  const plate = struckLook({ matter: matterOf("keep_knight") });
  const guard = struckLook({ matter: matterOf("keep_knight"), guarded: true });
  assert.equal(flesh.sparks[0], 0, "steel on flesh does not spark");
  assert.ok(plate.sparks[0] > 0, "steel on plate does");
  assert.notEqual(flesh.chips[1], plate.chips[1]);
  assert.equal(guard.cut, 0, "a turned blow leaves no cut");
  assert.equal(guard.chips[0], 0);
  assert.ok(guard.gain < plate.gain, "and lights the foe less than one that lands");
});

test("a heavy blow shows more than a light one on every kind of foe", () => {
  for (const matter of ["flesh", "bone", "wood", "metal", "spirit"] as const) {
    const l = struckLook({ matter }), h = struckLook({ matter, heavy: true });
    assert.ok(h.gain > l.gain && h.cut > l.cut, matter);
    assert.ok(h.sparks[0] + h.chips[0] > l.sparks[0] + l.chips[0], matter);
    assert.ok(h.sparks[0] + h.chips[0] <= 30, "never a fountain");
  }
});

test("the flash holds, then falls without a step", () => {
  assert.equal(flashLevel(FLASH_TIME), 1);
  assert.equal(flashLevel(0), 0);
  assert.equal(flashLevel(-1), 0);
  let last = 1;
  for (let t = FLASH_TIME; t >= 0; t -= 0.005) {
    const v = flashLevel(t);
    assert.ok(v <= last + 1e-9 && last - v < 0.2);
    last = v;
  }
});

test("texts never overlap, the newest stays put, and far apart texts do not move", () => {
  const l = new Lanes();
  l.begin();
  assert.equal(l.place(100, 200, 40, 20), 200);
  const b = l.place(110, 195, 40, 20), c = l.place(95, 200, 40, 20);
  assert.equal(b, 180);
  assert.equal(c, 160);
  assert.equal(l.place(300, 200, 40, 20), 200);
  l.begin();
  assert.equal(l.place(100, 200, 40, 20), 200, "a new frame starts empty");
});
