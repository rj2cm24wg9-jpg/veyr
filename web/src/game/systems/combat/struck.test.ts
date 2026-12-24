import { test } from "node:test";
import assert from "node:assert/strict";
import { AWAY, FLASH_TIME, Lanes, flashLevel, keepClear, matterOf, struckLook } from "./struck.ts";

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

test("a word that would rise onto the HUD stops under it, one under another; a foe's bar stays with its foe", () => {
  const l = new Lanes(), objective = { x: 130, y: 250, w: 230, h: 50 }, plaque = { x: 195, y: 330, w: 230, h: 58 };
  try {
    keepClear([objective, plaque]);
    l.begin();
    assert.equal(l.place(190, 260, 90, 20), 285, "one word fits between the objective and the plaque");
    assert.equal(l.place(190, 262, 90, 20), 369, "the next goes under both");
    assert.equal(l.place(130, 250, 50, 10), 250, "a bar does not move");
    assert.equal(l.place(320, 250, 60, 20), 250, "beside the objective is free");
    keepClear([objective]);
    l.begin(); l.begin(); // another fight: nothing left of the last
    assert.equal(l.place(190, 400, 60, 20), 400);
    assert.equal(l.place(190, 270, 60, 20), 285);
    assert.equal(l.place(190, 285, 60, 20), 305, "pushed up it would meet the objective: down instead");
    keepClear([objective, plaque, { x: 195, y: 470, w: 390, h: 222 }]);
    l.begin(); l.begin();
    assert.equal(l.place(190, 260, 90, 20), 285);
    assert.equal(l.place(190, 262, 90, 20), AWAY, "no room short of the buttons: it steps aside rather than cover them");
    assert.equal(l.place(330, 285, 60, 20), 285, "and takes no one's place");
  } finally { keepClear([]); }
});

test("a word moved off the HUD keeps its place; only a new one takes it, and the old one does not take it back", () => {
  const l = new Lanes(), objective = { x: 130, y: 250, w: 230, h: 50 }, plaque = { x: 195, y: 330, w: 230, h: 58 }, buttons = { x: 195, y: 470, w: 390, h: 222 };
  try {
    keepClear([objective]);
    l.begin();
    assert.equal(l.place(190, 260, 90, 20), 285);
    l.begin();
    assert.equal(l.place(190, 255, 90, 20), 285, "it does not follow its foe's sway");
    keepClear([]);
    l.begin();
    assert.equal(l.place(190, 250, 90, 20), 285, "nor hop back when the box goes");
    l.begin();
    assert.equal(l.place(190, 300, 90, 20), 300, "but a foe that comes nearer brings it along");

    keepClear([objective, plaque, buttons]); // one place, between the objective and the plaque
    l.begin(); l.begin();
    assert.equal(l.place(190, 260, 90, 20), 285);
    for (let frame = 0; frame < 4; frame++) {
      l.begin();
      assert.equal(l.place(190, 262, 40, 20), 285, "the new number has it");
      assert.equal(l.place(190, 260, 90, 20), AWAY, "and the word stays away: no blinking");
    }
  } finally { keepClear([]); }
});
