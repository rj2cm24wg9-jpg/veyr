import { test } from "node:test";
import assert from "node:assert/strict";
import { dawnBegins, dawnCard } from "./first-dawn.ts";

test("the morning begins only after supper, while Sera is still to be spoken to, and only once", () => {
  assert.equal(dawnBegins("", true, true), true);
  assert.equal(dawnBegins("", false, true), false);
  assert.equal(dawnBegins("", true, false), false);
  for (const s of ["new", "read", "done", "over"] as const) assert.equal(dawnBegins(s, true, true), false, s);
});

test("in the dark the card sends you to bed first; by day, or once slept, to the board", () => {
  assert.equal(dawnCard({ state: "new", night: true })!.title, "Sleep till first light");
  for (const c of [dawnCard({ state: "new", night: false }), dawnCard({ state: "read", night: true })]) {
    assert.equal(c!.title, "First dawn");
    assert.equal(c!.mark, "board");
  }
});

test("taking the notice finishes it, then the card is gone", () => {
  assert.equal(dawnCard({ state: "done", night: false })!.stage, "done");
  for (const state of ["", "over"] as const) assert.equal(dawnCard({ state, night: false }), null);
});
