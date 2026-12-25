import { test } from "node:test";
import assert from "node:assert/strict";
import { dawnBegins, dawnCard, nightfall, nightPassed } from "./first-dawn.ts";

test("the morning begins only after supper, while the castle is still ahead, and only once", () => {
  assert.equal(dawnBegins("", true, true), true);
  assert.equal(dawnBegins("", false, true), false);
  assert.equal(dawnBegins("", true, false), false);
  for (const s of ["new", "read", "done", "over"] as const) assert.equal(dawnBegins(s, true, true), false, s);
});

test("eaten by day says nothing; in the dark it sends you to bed; only the morning sends you to the board", () => {
  assert.equal(dawnCard({ state: "new", night: false }), null);
  assert.equal(dawnCard({ state: "new", night: true })!.title, "Sleep till first light");
  for (const night of [false, true]) {
    const c = dawnCard({ state: "read", night });
    assert.equal(c!.title, "First dawn");
    assert.equal(c!.mark, "board");
  }
});

test("a night has passed once evening came and it is day again, not after a nap by day", () => {
  const v = { night: false, seen: false, slept: false };
  assert.equal(nightPassed({ ...v, hour: 12 }), false, "supper at noon");
  assert.equal(nightPassed({ ...v, hour: 14, slept: true }), false, "a nap by day");
  assert.equal(nightfall(14), false);
  assert.equal(nightfall(18.4), true, "from here the bedroll sleeps to morning");
  assert.equal(nightPassed({ ...v, hour: 6.6, seen: true }), true);
  assert.equal(nightPassed({ ...v, hour: 23, night: true, seen: true }), false, "still dark");
  assert.equal(nightPassed({ ...v, hour: 23, night: true, seen: true, slept: true }), true, "slept while the shared clock held");
});

test("taking the notice finishes it, then the card is gone", () => {
  assert.equal(dawnCard({ state: "done", night: false })!.stage, "done");
  for (const state of ["", "over"] as const) assert.equal(dawnCard({ state, night: false }), null);
});
