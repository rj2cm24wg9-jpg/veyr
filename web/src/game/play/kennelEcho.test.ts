import assert from "node:assert/strict";
import test from "node:test";
import { echoBeat, isKennelEcho, KENNEL_ECHO } from "./kennelEcho.ts";

test("only the opted-in solo Royal Kennels hound is Kennel Echo", () => {
  assert.equal(isKennelEcho("1", true, "kn1", "kennel_hound", "kennel"), true);
  assert.equal(isKennelEcho(null, true, "kn1", "kennel_hound", "kennel"), false);
  assert.equal(isKennelEcho("0", true, "kn1", "kennel_hound", "kennel"), false);
  assert.equal(isKennelEcho("1", false, "kn1", "kennel_hound", "kennel"), false);
  assert.equal(isKennelEcho("1", true, "kn2", "kennel_hound", "kennel"), false);
  assert.equal(isKennelEcho("1", true, "kn1", "hound", "kennel"), false);
  assert.equal(isKennelEcho("1", true, "kn1", "kennel_hound", "hunt"), false);
});

test("the echo has exactly two damage windows, separated by a warning", () => {
  const { echo, active, tell, recover, range, size } = KENNEL_ECHO.bark;
  assert.equal(echoBeat(0, echo), "first");
  assert.equal(echoBeat(echo.pulse, echo), "gap");
  assert.equal(echoBeat(echo.pulse + echo.gap, echo), "second");
  assert.equal(echoBeat(active, echo), "done");
  assert.ok(range <= size && tell >= 1.25 && echo.gap >= 0.9 && recover > tell);
});
