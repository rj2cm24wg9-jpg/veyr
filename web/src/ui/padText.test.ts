import { test } from "node:test";
import assert from "node:assert/strict";
import { TIPS } from "../game/data/codex.ts";
import { padText } from "./padText.ts";

test("touch advice is left alone on a phone", () => {
  for (const t of Object.values(TIPS)) assert.equal(padText(t, false), t);
});

test("with a controller no hint says to tap, and the buttons are named", () => {
  for (const t of [...Object.values(TIPS), "Learned Ember · tap the flame button"]) assert.doesNotMatch(padText(t, true), /\btap\b|flame button/i);
  assert.match(padText(TIPS.fight, true), /^RT to strike/);
  assert.match(padText(TIPS.block, true), /^Hold LT to guard/);
  assert.equal(padText("Learned Ember · tap the flame button", true), "Learned Ember · press LB + X");
});
