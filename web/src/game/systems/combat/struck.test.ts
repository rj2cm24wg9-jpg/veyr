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

test("words rising together stop one under another at the HUD, and none leaps the rest", () => {
  const l = new Lanes();
  try {
    keepClear([{ x: 200, y: 100, w: 300, h: 40 }]);
    l.begin(); l.begin();
    let a = 0, b = 0, c = 0;
    for (let frame = 0; frame < 120; frame++) {
      l.begin();
      const y = 240 - frame * 1.5;
      const c1 = l.place(200, y + 6, 30, 26), b1 = l.place(200, y + 3, 70, 20), a1 = l.place(200, y, 90, 20);
      if (frame) for (const [now, then] of [[a1, a], [b1, b], [c1, c]]) assert.ok(Math.abs(now - then) <= 6, `frame ${frame}: ${then} to ${now}`);
      [a, b, c] = [a1, b1, c1];
    }
    assert.ok(a >= 130 && b > a && c > b, `${a} ${b} ${c}: under the box, in the order they rose`);
  } finally { keepClear([]); }
});

test("a banner that opens over a word already read sends it off; a number just struck moves under the banner", () => {
  const l = new Lanes(), banner = { x: 200, y: 200, w: 400, h: 120 };
  try {
    for (const [frames, want] of [[30, AWAY], [3, 270]]) {
      keepClear([]);
      l.begin(); l.begin();
      for (let i = 0; i < frames; i++) { l.begin(); assert.equal(l.place(200, 200, 60, 20), 200); }
      keepClear([banner]);
      l.begin();
      assert.equal(l.place(200, 200, 60, 20), want);
      keepClear([]);
      l.begin();
      assert.equal(l.place(200, 200, 60, 20), want, "and it does not come back, or hop again");
    }
  } finally { keepClear([]); }
});

test("on the most crowded phone screen a blow's number is always seen, wherever its foe stands", () => {
  // every HUD box of a 390 by 664 screen as a riposte lands, with a party, a message and a banner: left, top, right, bottom
  const phone = [
    [14, 414, 58, 458], [8, 506, 132, 630], [241, 428, 372, 474], [282, 558, 370, 646], [204, 586, 268, 650], [218, 512, 276, 570],
    [144, 480, 190, 526], [90, 360, 300, 418], [176, 8, 214, 52], [14, 458, 58, 502], [12, 56, 184, 218], [12, 260, 254, 282],
    [20, 286, 246, 339], [230, 56, 378, 100], [290, 100, 378, 188], [12, 222, 284, 259], [262, 265, 384, 302], [262, 302, 384, 355],
  ];
  const l = new Lanes();
  try {
    keepClear(phone.map(([a, b, c, d]) => ({ x: (a + c) / 2, y: (b + d) / 2, w: c - a + 4, h: d - b + 12 })));
    for (let x = 16; x <= 374; x += 6) for (let y = -20; y <= 700; y += 20) {
      l.begin(); l.begin();
      let first: number[] = [];
      for (let frame = 0; frame < 3; frame++) {
        l.begin();
        const at = [l.place(x, y - frame, 28, 21), l.place(x + 4, y + 6 - frame, 32, 26)], tall = [21, 26], wide = [28, 32];
        at.forEach((q, i) => {
          assert.ok(q - tall[i] / 2 >= 0 && q + tall[i] / 2 <= 664, `a number at ${x},${y} is off the screen: ${q}`);
          for (const [a, b, c, d] of phone) assert.ok(x + i * 4 + wide[i] / 2 <= a || x + i * 4 - wide[i] / 2 >= c || q + tall[i] / 2 <= b || q - tall[i] / 2 >= d, `a number at ${x},${y} lies on the HUD: ${q}`);
        });
        assert.ok(Math.abs(at[0] - at[1]) >= 23, `two numbers at ${x},${y} print over one another: ${at}`);
        if (frame) at.forEach((q, i) => assert.ok(Math.abs(q - first[i]) <= 8, `a number at ${x},${y} hops from ${first[i]} to ${q}`));
        first = at;
      }
    }
  } finally { keepClear([]); }
});

test("a number that has to go up past the HUD is not seen on the way", () => {
  const l = new Lanes(), message = { x: 200, y: 300, w: 400, h: 60 }, buttons = { x: 200, y: 460, w: 400, h: 200 }, top = { x: 200, y: 10, w: 60, h: 20 };
  try {
    keepClear([buttons, top]);
    l.begin(); l.begin();
    assert.equal(l.place(200, 340, 28, 21), 340);
    keepClear([buttons, top, message, { x: 200, y: 345, w: 400, h: 30 }]);
    l.begin();
    assert.equal(l.place(200, 339, 28, 21), AWAY, "one frame out of sight");
    for (let frame = 0; frame < 3; frame++) {
      l.begin();
      assert.equal(l.place(200, 338 - frame, 28, 21), 259.5, "then over the message, and there it stays");
    }
  } finally { keepClear([]); }
});
