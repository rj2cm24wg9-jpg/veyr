import { test } from "node:test";
import assert from "node:assert/strict";
import { arrivals, lightRaid, nightOf, RAID, raidPay, stepRaid, wavesFor, watchfireLabel } from "./raid.ts";

test("a raid runs horn, wave, horn, wave, horn, wave, held", () => {
  const r = lightRaid(0, 0, 1, 0), seen: string[] = [];
  for (let i = 0; i < 400 && seen.at(-1) !== "held"; i++) {
    const e = stepRaid(r, 0.1, 0, 3, false);
    if (e) seen.push(e);
  }
  assert.deepEqual(seen, ["arrive", "horn", "arrive", "horn", "arrive", "held"]);
});

test("a wave waits for its last raider", () => {
  const r = lightRaid(0, 0, 1, 0);
  assert.equal(stepRaid(r, RAID.first, 0, 3, false), "arrive");
  for (let i = 0; i < 600; i++) assert.equal(stepRaid(r, 0.1, 1, 3, false), null);
  assert.equal(stepRaid(r, 0.1, 0, 3, false), "horn");
});

test("falling loses it at once; leaving loses it only after a while", () => {
  assert.equal(stepRaid(lightRaid(0, 0, 1, 0), 0.1, 2, 3, true), "lost");
  const r = lightRaid(0, 0, 1, 0);
  assert.equal(stepRaid(r, RAID.patience - 1, 2, RAID.leave + 1, false), null);
  assert.equal(stepRaid(r, 0.1, 2, 3, false), null); // came back
  assert.equal(r.away, 0);
  assert.equal(stepRaid(r, RAID.patience + 1, 2, RAID.leave + 1, false), "lost");
});

test("waves grow with level, stay at four or fewer, and pay by the raider", () => {
  let last = 0;
  for (const level of [1, 3, 6, 14]) {
    const w = wavesFor(level);
    assert.equal(w.length, 3);
    assert.ok(w.every((x) => x.length <= 4));
    assert.ok(raidPay(w) > last);
    last = raidPay(w);
  }
  assert.equal(wavesFor(100), wavesFor(14));
});

test("raiders arrive on open ground, apart from each other", () => {
  const r = { ...lightRaid(10, -5, 14, 1), wave: 2 };
  const open = (x: number) => x < 12; // the side they would come from is shut
  const at = arrivals(r, open);
  assert.equal(at.length, 4);
  for (const [i, a] of at.entries()) {
    assert.ok(open(a.x));
    assert.ok(Math.hypot(a.x - r.x, a.z - r.z) >= 10);
    for (const b of at.slice(i + 1)) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 1.4);
  }
  assert.deepEqual(arrivals(r, () => false), []);
});

test("one night runs past midnight", () => {
  assert.equal(nightOf(3, 22), nightOf(4, 2));
  assert.notEqual(nightOf(3, 22), nightOf(4, 22));
});

test("the prompt says what the fire will do", () => {
  assert.equal(watchfireLabel(null, 0, false, false), "Watchfire · light it after dark");
  assert.equal(watchfireLabel(null, 0, true, false), "Light the watchfire");
  assert.equal(watchfireLabel({ ...lightRaid(0, 0, 1, 0), phase: "fight" }, 2, true, false), "Wave 1 of 3 · 2 left");
});

test("raiders shut out for long enough give it up, but not if a way opens first", () => {
  const r = lightRaid(0, 0, 1, 0);
  assert.equal(stepRaid(r, RAID.first + 0.1, 0, 1, false), "arrive");
  assert.equal(stepRaid(r, RAID.shut - 1, 2, 1, false, true), null);
  assert.equal(stepRaid(r, 0.1, 2, 1, false, false), null);
  assert.equal(stepRaid(r, RAID.shut - 1, 2, 1, false, true), null);
  assert.equal(stepRaid(r, 2, 2, 1, false, true), "lost");
});
